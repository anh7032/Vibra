import { useCallback, useEffect, useRef, useState } from "react";
import { MedianSmoother, detectPitch, noteInfo, rms, type NoteInfo } from "@vibra/pitch-core";

export type MicStatus = "idle" | "starting" | "listening" | "denied" | "error";

export interface PitchSample {
  /** performance.now() when the frame was analysed. */
  time: number;
  /** Smoothed frequency in Hz, or null when silent / unvoiced. */
  frequency: number | null;
}

export interface SpikeStats {
  sampleRate: number;
  /** Browser-reported input pipeline latency, in ms (0 if unknown). */
  baseLatencyMs: number;
  /** Average YIN cost per frame, in ms. */
  analysisMs: number;
  /** Frames analysed per second. */
  fps: number;
  /** Loudest frame of the last second, in dBFS. */
  peakDb: number;
}

export interface MicPitch {
  status: MicStatus;
  error: string | null;
  note: NoteInfo | null;
  frequency: number | null;
  stats: SpikeStats | null;
  /** Last ~6 seconds of pitch, newest last. Read by the canvas each frame. */
  history: React.RefObject<PitchSample[]>;
  /** While this holds a list, every pitch is added to it. */
  recording: React.RefObject<PitchSample[] | null>;
  /** Resolves to whether the microphone is on. */
  start: () => Promise<boolean>;
  stop: () => void;
}

const FRAME_SIZE = 2048;
const HISTORY_MS = 6000;
/** About ten minutes at 60 fps; a forgotten recording must not fill the memory. */
const MAX_RECORDED = 36_000;

export function useMicPitch(): MicPitch {
  const [status, setStatus] = useState<MicStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<NoteInfo | null>(null);
  const [frequency, setFrequency] = useState<number | null>(null);
  const [stats, setStats] = useState<SpikeStats | null>(null);

  const history = useRef<PitchSample[]>([]);
  const recording = useRef<PitchSample[] | null>(null);
  const teardown = useRef<(() => void) | null>(null);

  const stop = useCallback(() => {
    teardown.current?.();
    teardown.current = null;
    setStatus("idle");
    setNote(null);
    setFrequency(null);
  }, []);

  const start = useCallback(async () => {
    if (teardown.current) return true;
    setStatus("starting");
    setError(null);
    try {
      // Raw voice: browser "voice call" processing bends pitch and kills sustained notes.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const context = new AudioContext({ latencyHint: "interactive" });
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = FRAME_SIZE;
      source.connect(analyser);

      const frame = new Float32Array(FRAME_SIZE);
      // Hold ~80 ms (5 frames at 60 fps) across dropouts so a sung note stays one line.
      const smoother = new MedianSmoother(5, 5);
      let raf = 0;
      let costTotal = 0;
      let frames = 0;
      let windowStart = performance.now();
      let peak = 0;

      const tick = () => {
        raf = requestAnimationFrame(tick);
        analyser.getFloatTimeDomainData(frame);
        const t0 = performance.now();
        const estimate = detectPitch(frame, context.sampleRate);
        const t1 = performance.now();
        costTotal += t1 - t0;
        frames++;
        peak = Math.max(peak, rms(frame));

        const smoothed = smoother.push(estimate && estimate.clarity > 0.7 ? estimate.frequency : null);
        const samples = history.current;
        const sample = { time: t1, frequency: smoothed };
        samples.push(sample);
        if (recording.current && recording.current.length < MAX_RECORDED) recording.current.push(sample);
        while (samples.length > 0 && t1 - samples[0]!.time > HISTORY_MS) samples.shift();

        setFrequency(smoothed);
        setNote(smoothed ? noteInfo(smoothed) : null);

        if (t1 - windowStart >= 1000) {
          setStats({
            sampleRate: context.sampleRate,
            baseLatencyMs: (context.baseLatency ?? 0) * 1000,
            analysisMs: costTotal / frames,
            fps: (frames * 1000) / (t1 - windowStart),
            peakDb: peak > 0 ? 20 * Math.log10(peak) : -Infinity,
          });
          peak = 0;
          costTotal = 0;
          frames = 0;
          windowStart = t1;
        }
      };
      tick();

      teardown.current = () => {
        cancelAnimationFrame(raf);
        stream.getTracks().forEach((track) => track.stop());
        void context.close();
        history.current = [];
      };
      setStatus("listening");
      return true;
    } catch (err) {
      const denied = err instanceof DOMException && err.name === "NotAllowedError";
      setStatus(denied ? "denied" : "error");
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  }, []);

  useEffect(() => () => teardown.current?.(), []);

  return { status, error, note, frequency, stats, history, recording, start, stop };
}
