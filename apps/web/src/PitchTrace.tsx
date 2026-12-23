import { useEffect, useRef } from "react";
import { frequencyToMidi } from "@vibra/pitch-core";
import type { PitchSample } from "./useMicPitch";
import type { RunningSong } from "./useSong";

export const LOW_MIDI = 40; // E2
export const HIGH_MIDI = 84; // C6
const WINDOW_MS = 6000;
/** Where "now" sits while a song runs, leaving room on the right for the notes to come. */
const PLAYHEAD = 0.35;
const NAMES = ["Đô", "", "Rê", "", "Mi", "Fa", "", "Son", "", "La", "", "Si"];

interface Props {
  history: React.RefObject<PitchSample[]>;
  song: React.RefObject<RunningSong | null>;
  /** Hides the hint once there is something to look at. */
  active: boolean;
}

/** Six seconds of scrolling piano-roll: the sung pitch, over the song's notes when one is running. */
export function PitchTrace({ history, song, active }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;

    const css = getComputedStyle(document.documentElement);
    const color = (name: string) => css.getPropertyValue(name).trim();

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const dpr = window.devicePixelRatio || 1;
      const { clientWidth: w, clientHeight: h } = canvas;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const gutter = 44;
      const pad = 12; // keeps the top and bottom labels inside the chart
      const y = (midi: number) => h - pad - ((midi - LOW_MIDI) / (HIGH_MIDI - LOW_MIDI)) * (h - 2 * pad);

      // Semitone grid; natural notes brighter, C rows labelled with the octave.
      ctx.font = "500 10px 'JetBrains Mono', monospace";
      ctx.textBaseline = "middle";
      for (let m = LOW_MIDI; m <= HIGH_MIDI; m++) {
        const pc = m % 12;
        const natural = NAMES[pc] !== "";
        ctx.strokeStyle = color(pc === 0 ? "--grid-strong" : natural ? "--grid" : "--grid-faint");
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gutter, Math.round(y(m)) + 0.5);
        ctx.lineTo(w, Math.round(y(m)) + 0.5);
        ctx.stroke();
        if (pc === 0 || pc === 9) {
          ctx.fillStyle = color("--ink-faint");
          ctx.fillText(`${NAMES[pc]}${Math.floor(m / 12) - 1}`, 6, y(m));
        }
      }

      const now = performance.now();
      const running = song.current;
      const nowX = running ? gutter + PLAYHEAD * (w - gutter) : w;
      const x = (time: number) => nowX - ((now - time) / WINDOW_MS) * (w - gutter);

      if (running) {
        const barHeight = Math.max(6, y(0) - y(1));
        ctx.save();
        ctx.beginPath();
        ctx.rect(gutter, 0, w - gutter, h);
        ctx.clip();
        ctx.font = "500 13px Inter, system-ui, sans-serif";
        for (const n of running.notes) {
          const left = x(running.startedAt + n.startMs);
          const right = x(running.startedAt + n.endMs);
          if (right < gutter || left > w) continue;
          const isNow = left <= nowX && right > nowX;
          ctx.fillStyle = color(isNow ? "--note-now" : "--note");
          ctx.beginPath();
          ctx.roundRect(left + 1, y(n.midi) - barHeight / 2, Math.max(2, right - left - 2), barHeight, barHeight / 2);
          ctx.fill();
          ctx.fillStyle = color(isNow ? "--ink" : "--ink-soft");
          ctx.fillText(n.lyric, left + 2, y(n.midi) - barHeight / 2 - 10);
        }
        ctx.fillStyle = color("--ink-faint");
        ctx.fillRect(Math.round(nowX), 0, 1, h);
        ctx.restore();
      }

      // The trace: newest sample at "now".
      const samples = history.current ?? [];
      ctx.strokeStyle = color("--accent");
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = color("--accent");
      ctx.shadowBlur = 12;
      ctx.beginPath();
      let pen = false;
      for (const s of samples) {
        const px = x(s.time);
        if (s.frequency === null || px < gutter) {
          pen = false;
          continue;
        }
        const py = y(frequencyToMidi(s.frequency));
        if (pen) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        pen = true;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [history, song]);

  return (
    <div className="trace">
      <canvas ref={canvasRef} aria-label="Biểu đồ cao độ giọng hát trong 6 giây gần nhất" />
      {!active && <p className="trace-hint">Đường giọng của bạn sẽ chạy ở đây</p>}
    </div>
  );
}
