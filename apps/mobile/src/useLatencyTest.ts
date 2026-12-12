import { useCallback, useEffect, useRef, useState } from "react";
import { AudioContext, AudioManager, AudioRecorder } from "react-native-audio-api";
import { detectOnsets, makeClick, matchLatencies, peakDb, summarizeLatencies, type LatencySummary } from "@vibra/pitch-core";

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
   * Diagnostic: the clock join used (both clocks matched against the system
   * clock over the whole run) minus a naive join read once at recorder start.
   * Shows how far off the naive join would have been.
   */
  anchorShiftMs: number;
  /** What the audio library itself claims (output + base latency). */
  reportedMs: number;
  /** Loudest sound the mic heard, in dBFS. Below about -50 the clicks are too quiet. */
  peakDb: number;
  /**
   * Samples received ÷ samples the recorder's own timestamps say should have
   * arrived, in %. Far from 100 means dropped audio or a wrong sample rate.
   */
  framesPct: number;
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

      // Each chunk carries the recorder's own timestamp, so a dropped chunk
      // cannot shift the ones after it.
      const chunks: { when: number; data: Float32Array }[] = [];
      let sr = SAMPLE_RATE;
      // The recorder and the player keep separate clocks. Match each against the
      // system clock; the smallest gap seen is the one with the least delivery
      // delay, which is close to constant from run to run.
      const nowS = () => performance.now() / 1000;
      let recZero = Infinity;
      let ctxZero = Infinity;
      const sampleCtx = () => {
        ctxZero = Math.min(ctxZero, nowS() - context.currentTime);
      };
      const subscribed = recorder.onAudioReady(
        { sampleRate: SAMPLE_RATE, bufferLength: 1024, channelCount: 1 },
        (event) => {
          sr = event.buffer.sampleRate;
          recZero = Math.min(recZero, nowS() - (event.when + event.numFrames / sr));
          sampleCtx();
          chunks.push({ when: event.when, data: event.buffer.getChannelData(0).slice(0, event.numFrames) });
        },
      );
      if (subscribed.status === "error") throw new Error(subscribed.message);

      const before = context.currentTime;
      const started = await recorder.start();
      const after = context.currentTime;
      if (started.status === "error") throw new Error(started.message);
      const naiveAnchor = (before + after) / 2;
      const ticker = setInterval(sampleCtx, 5);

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
      clearInterval(ticker);
      // Player-clock time at which the recorder's clock read zero.
      const anchor = recZero - ctxZero;
      const reportedMs = ((context.outputLatency || 0) + (context.baseLatency || 0)) * 1000;
      release();

      if (chunks.length === 0) throw new Error("micro không gửi âm thanh nào về");
      const heard: number[] = [];
      let loudest = -Infinity;
      let received = 0;
      // Detect per chunk-run so each onset is timed from its own chunk's timestamp.
      const recording = new Float32Array(chunks.reduce((n, c) => n + c.data.length, 0));
      const starts: number[] = [];
      for (const c of chunks) {
        starts.push(received);
        recording.set(c.data, received);
        received += c.data.length;
      }
      loudest = peakDb(recording);
      for (const i of detectOnsets(recording, sr)) {
        let k = starts.length - 1;
        while (k > 0 && starts[k]! > i) k--;
        heard.push(anchor + chunks[k]!.when + (i - starts[k]!) / sr);
      }
      const last = chunks[chunks.length - 1]!;
      const span = last.when + last.data.length / sr - chunks[0]!.when;

      setResult({
        summary: summarizeLatencies(matchLatencies(emitted, heard, SPACING_S * 0.9)),
        anchorShiftMs: (anchor - naiveAnchor) * 1000,
        reportedMs,
        peakDb: loudest,
        framesPct: span > 0 ? (received / (span * sr)) * 100 : 0,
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
