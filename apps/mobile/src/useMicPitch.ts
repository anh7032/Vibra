import { useCallback, useEffect, useRef, useState } from "react";
import { AudioManager, AudioRecorder } from "react-native-audio-api";
import { MedianSmoother, detectPitch, noteInfo, rms, type NoteInfo } from "@vibra/pitch-core";

export type MicStatus = "idle" | "starting" | "listening" | "denied" | "error";

export interface PitchSample {
  time: number;
  frequency: number | null;
}

export interface SpikeStats {
  sampleRate: number;
  /** Samples per native callback. */
  bufferLength: number;
  /** Average YIN cost per analysed frame on the JS thread, in ms. */
  analysisMs: number;
  /** Native callbacks delivered per second. */
  callbacksPerSecond: number;
  /** Loudest frame of the last second, in dBFS (0 = clipping, below -48 = treated as silence). */
  peakDb: number;
}

const FRAME_SIZE = 2048;
const BUFFER_LENGTH = 1024;
const SAMPLE_RATE = 48000;
const HISTORY_MS = 6000;
/** Re-render at most this often; analysis still runs on every callback. */
const UI_INTERVAL_MS = 33;

export function useMicPitch() {
  const [status, setStatus] = useState<MicStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<NoteInfo | null>(null);
  const [frequency, setFrequency] = useState<number | null>(null);
  const [stats, setStats] = useState<SpikeStats | null>(null);
  const [history, setHistory] = useState<PitchSample[]>([]);

  const recorder = useRef<AudioRecorder | null>(null);

  const stop = useCallback(() => {
    const r = recorder.current;
    recorder.current = null;
    if (r) {
      r.clearOnAudioReady();
      void r.stop();
    }
    setStatus("idle");
    setNote(null);
    setFrequency(null);
    setHistory([]);
  }, []);

  const start = useCallback(async () => {
    if (recorder.current) return;
    setStatus("starting");
    setError(null);

    const permission = await AudioManager.requestRecordingPermissions();
    if (permission !== "Granted") {
      setStatus("denied");
      return;
    }

    // "unprocessed" skips Android's voice-call AGC/noise suppression, which bends pitch.
    const r = new AudioRecorder({ androidInputPreset: "unprocessed" });
    const ring = new Float32Array(FRAME_SIZE);
    // Hold ~85 ms (4 callbacks) across dropouts so a sung note stays one line.
    const smoother = new MedianSmoother(5, 4);
    const samples: PitchSample[] = [];
    let filled = 0;
    let costTotal = 0;
    let analysed = 0;
    let callbacks = 0;
    let windowStart = Date.now();
    let lastUi = 0;
    let lastRate = SAMPLE_RATE;
    let peak = 0;

    const subscribed = r.onAudioReady(
      { sampleRate: SAMPLE_RATE, bufferLength: BUFFER_LENGTH, channelCount: 1 },
      (event) => {
        callbacks++;
        const chunk = event.buffer.getChannelData(0);
        lastRate = event.buffer.sampleRate;

        // Slide the newest samples into a fixed analysis window.
        if (chunk.length >= FRAME_SIZE) {
          ring.set(chunk.subarray(chunk.length - FRAME_SIZE));
        } else {
          ring.copyWithin(0, chunk.length);
          ring.set(chunk, FRAME_SIZE - chunk.length);
        }
        filled = Math.min(FRAME_SIZE, filled + chunk.length);
        if (filled < FRAME_SIZE) return;

        const t0 = performance.now();
        const estimate = detectPitch(ring, lastRate);
        costTotal += performance.now() - t0;
        analysed++;
        peak = Math.max(peak, rms(ring));

        const now = Date.now();
        const smoothed = smoother.push(estimate && estimate.clarity > 0.7 ? estimate.frequency : null);
        samples.push({ time: now, frequency: smoothed });
        while (samples.length > 0 && now - samples[0]!.time > HISTORY_MS) samples.shift();

        if (now - lastUi >= UI_INTERVAL_MS) {
          lastUi = now;
          setFrequency(smoothed);
          setNote(smoothed ? noteInfo(smoothed) : null);
          setHistory(samples.slice());
        }
        if (now - windowStart >= 1000) {
          setStats({
            sampleRate: lastRate,
            bufferLength: chunk.length,
            analysisMs: analysed ? costTotal / analysed : 0,
            callbacksPerSecond: (callbacks * 1000) / (now - windowStart),
            peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity,
          });
          peak = 0;
          costTotal = 0;
          analysed = 0;
          callbacks = 0;
          windowStart = now;
        }
      },
    );
    if (subscribed.status === "error") {
      setStatus("error");
      setError(subscribed.message);
      return;
    }

    const started = await r.start();
    if (started.status === "error") {
      r.clearOnAudioReady();
      setStatus("error");
      setError(started.message);
      return;
    }
    recorder.current = r;
    setStatus("listening");
  }, []);

  useEffect(() => () => stop(), [stop]);

  return { status, error, note, frequency, stats, history, start, stop };
}
