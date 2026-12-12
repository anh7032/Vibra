import { useCallback, useEffect, useRef, useState } from "react";
import { AudioContext, AudioManager, AudioRecorder } from "react-native-audio-api";
import { detectOnsets, makeClick, matchLatencies, summarizeLatencies, type LatencySummary } from "@vibra/pitch-core";

export const CLICKS = 8;
/** Gap between clicks; also the longest delay we can tell apart from the next click. */
const SPACING_S = 1;
const LEAD_IN_S = 0.8;
const TAIL_S = 0.9;
const SAMPLE_RATE = 48000;

export type LatencyPhase = "idle" | "running" | "done" | "denied" | "error";

export interface LatencyResult {
  summary: LatencySummary | null;
  /**
   * The recorder and the player run on different clocks. We read the player's
   * clock just before and just after starting the recorder; half that window is
   * how far off every number above can be in this run.
   */
  anchorUncertaintyMs: number;
  /** What the audio library itself claims (output + base latency). */
  reportedMs: number;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function useLatencyTest() {
  const [phase, setPhase] = useState<LatencyPhase>("idle");
  const [result, setResult] = useState<LatencyResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<{ recorder: AudioRecorder; context: AudioContext } | null>(null);

  const release = useCallback(() => {
    const a = active.current;
    active.current = null;
    if (!a) return;
    a.recorder.clearOnAudioReady();
    void a.recorder.stop();
    void a.context.close();
  }, []);

  useEffect(() => release, [release]);

  const run = useCallback(async () => {
    if (active.current) return;
    setPhase("running");
    setResult(null);
    setError(null);

    try {
      const permission = await AudioManager.requestRecordingPermissions();
      if (permission !== "Granted") {
        setPhase("denied");
        return;
      }

      const context = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" });
      await context.resume();
      const recorder = new AudioRecorder({ androidInputPreset: "unprocessed" });
      active.current = { recorder, context };

      // Recorder time of each chunk = `when` of the first chunk + frames received
      // since; counting frames ourselves keeps it sample-exact.
      const chunks: Float32Array[] = [];
      let firstWhen: number | null = null;
      let sr = SAMPLE_RATE;
      const subscribed = recorder.onAudioReady(
        { sampleRate: SAMPLE_RATE, bufferLength: 1024, channelCount: 1 },
        (event) => {
          if (firstWhen === null) firstWhen = event.when;
          sr = event.buffer.sampleRate;
          chunks.push(event.buffer.getChannelData(0).slice(0, event.numFrames));
        },
      );
      if (subscribed.status === "error") throw new Error(subscribed.message);

      const before = context.currentTime;
      const started = await recorder.start();
      const after = context.currentTime;
      if (started.status === "error") throw new Error(started.message);
      // Player-clock time at which the recorder's clock read zero.
      const anchor = (before + after) / 2;

      const click = makeClick(context.sampleRate);
      const clickBuffer = context.createBuffer(1, click.length, context.sampleRate);
      clickBuffer.getChannelData(0).set(click);
      const t0 = context.currentTime + LEAD_IN_S;
      const emitted: number[] = [];
      for (let k = 0; k < CLICKS; k++) {
        const source = context.createBufferSource();
        source.buffer = clickBuffer;
        source.connect(context.destination);
        const at = t0 + k * SPACING_S;
        source.start(at);
        emitted.push(at);
      }

      await wait((LEAD_IN_S + CLICKS * SPACING_S + TAIL_S) * 1000);
      const reportedMs = ((context.outputLatency || 0) + (context.baseLatency || 0)) * 1000;
      release();

      if (chunks.length === 0 || firstWhen === null) throw new Error("micro không gửi âm thanh nào về");
      const recording = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
      let offset = 0;
      for (const c of chunks) {
        recording.set(c, offset);
        offset += c.length;
      }

      const recordStart = anchor + firstWhen;
      const heard = detectOnsets(recording, sr).map((i) => recordStart + i / sr);
      setResult({
        summary: summarizeLatencies(matchLatencies(emitted, heard, SPACING_S * 0.9)),
        anchorUncertaintyMs: ((after - before) / 2) * 1000,
        reportedMs,
      });
      setPhase("done");
    } catch (e) {
      release();
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    }
  }, [release]);

  return { phase, result, error, run };
}
