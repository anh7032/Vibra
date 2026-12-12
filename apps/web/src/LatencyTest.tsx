import { useEffect, useRef, useState } from "react";
import { detectOnsets, makeClick, matchLatencies, summarizeLatencies, type LatencySummary } from "@vibra/pitch-core";

const CLICKS = 8;
/** Gap between clicks; also the longest delay we can tell apart from the next click. */
const SPACING_S = 1;
const LEAD_IN_S = 0.6;
const TAIL_S = 0.9;

// Copies the microphone into JS with the context frame it arrived at, so the
// recording and the scheduled clicks share one clock.
const TAP_SOURCE = `
class VibraTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(4096); this.n = 0; this.start = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) {
      if (this.n === 0) this.start = currentFrame;
      this.buf.set(ch, this.n);
      this.n += ch.length;
      if (this.n + 128 > this.buf.length) {
        this.port.postMessage({ start: this.start, data: this.buf.slice(0, this.n) });
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor("vibra-tap", VibraTap);
`;

type Phase = "idle" | "running" | "done" | "error";

interface Result {
  summary: LatencySummary | null;
  /** What the browser itself claims (output + base latency), for comparison. */
  reportedMs: number;
  sampleRate: number;
}

export function LatencyTest() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cleanup = useRef<(() => void) | null>(null);

  useEffect(() => () => cleanup.current?.(), []);

  const run = async () => {
    setPhase("running");
    setResult(null);
    setError(null);
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    let url: string | null = null;
    cleanup.current = () => {
      stream?.getTracks().forEach((t) => t.stop());
      void context?.close();
      if (url) URL.revokeObjectURL(url);
    };

    try {
      // Echo cancellation would erase the very clicks we are listening for.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      context = new AudioContext({ latencyHint: "interactive" });
      await context.resume();
      url = URL.createObjectURL(new Blob([TAP_SOURCE], { type: "application/javascript" }));
      await context.audioWorklet.addModule(url);

      const sr = context.sampleRate;
      const chunks: { start: number; data: Float32Array }[] = [];
      const tap = new AudioWorkletNode(context, "vibra-tap", { numberOfInputs: 1, numberOfOutputs: 1 });
      tap.port.onmessage = (e: MessageEvent<{ start: number; data: Float32Array }>) => chunks.push(e.data);
      const mute = context.createGain();
      mute.gain.value = 0;
      context.createMediaStreamSource(stream).connect(tap).connect(mute).connect(context.destination);

      const click = makeClick(sr);
      const clickBuffer = context.createBuffer(1, click.length, sr);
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

      const totalMs = (LEAD_IN_S + CLICKS * SPACING_S + TAIL_S) * 1000;
      await new Promise((resolve) => setTimeout(resolve, totalMs));

      if (chunks.length === 0) throw new Error("micro không gửi âm thanh nào về");
      const first = chunks[0]!.start;
      const last = chunks[chunks.length - 1]!;
      const recording = new Float32Array(last.start + last.data.length - first);
      for (const c of chunks) recording.set(c.data, c.start - first);

      const heard = detectOnsets(recording, sr).map((i) => (first + i) / sr);
      const summary = summarizeLatencies(matchLatencies(emitted, heard, SPACING_S * 0.9));
      setResult({
        summary,
        reportedMs: ((context.outputLatency || 0) + context.baseLatency) * 1000,
        sampleRate: sr,
      });
      setPhase("done");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase("error");
    } finally {
      cleanup.current?.();
      cleanup.current = null;
    }
  };

  const s = result?.summary;
  return (
    <section className="latency">
      <h2 className="reference-title">Đo độ trễ loa → micro</h2>
      <p className="action-hint">
        Phát {CLICKS} tiếng “tíc” rồi nghe lại qua micro để đo tổng độ trễ. Để máy yên tĩnh, bật loa vừa đủ nghe
        (hoặc kê tai nghe sát micro). Mất khoảng {Math.round(LEAD_IN_S + CLICKS * SPACING_S + TAIL_S)} giây.
      </p>
      <button className="btn btn-ghost" onClick={() => void run()} disabled={phase === "running"}>
        {phase === "running" ? "Đang đo…" : phase === "done" ? "Đo lại" : "Bắt đầu đo"}
      </button>

      {phase === "done" && !s && (
        <p className="notice">Micro không nghe thấy tiếng tíc nào. Tăng âm lượng loa rồi đo lại.</p>
      )}
      {phase === "error" && <p className="notice">Không đo được: {error}</p>}
      {s && result && (
        <dl className="latency-result" aria-live="polite">
          <div><dt>Độ trễ (trung vị)</dt><dd>{s.medianMs.toFixed(0)} ms</dd></div>
          <div><dt>Dao động giữa các lần</dt><dd>±{(s.spreadMs / 2).toFixed(1)} ms</dd></div>
          <div><dt>Thấp nhất – cao nhất</dt><dd>{s.minMs.toFixed(0)}–{s.maxMs.toFixed(0)} ms</dd></div>
          <div><dt>Nghe được</dt><dd>{s.count}/{s.count + s.missed} tiếng</dd></div>
          <div><dt>Trình duyệt tự báo</dt><dd>{result.reportedMs.toFixed(0)} ms</dd></div>
        </dl>
      )}
    </section>
  );
}
