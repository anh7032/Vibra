import { useEffect, useRef } from "react";
import { frequencyToMidi } from "@vibra/pitch-core";
import type { PitchSample } from "./useMicPitch";

const LOW_MIDI = 40; // E2
const HIGH_MIDI = 84; // C6
const WINDOW_MS = 6000;
const NAMES = ["Đô", "", "Rê", "", "Mi", "Fa", "", "Son", "", "La", "", "Si"];

interface Props {
  history: React.RefObject<PitchSample[]>;
  active: boolean;
}

/** Scrolling piano-roll of the sung pitch over the last six seconds. */
export function PitchTrace({ history, active }: Props) {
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

      // The trace: newest sample at the right edge.
      const samples = history.current ?? [];
      const now = performance.now();
      ctx.strokeStyle = color("--accent");
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.shadowColor = color("--accent");
      ctx.shadowBlur = 12;
      ctx.beginPath();
      let pen = false;
      for (const s of samples) {
        const x = w - ((now - s.time) / WINDOW_MS) * (w - gutter);
        if (s.frequency === null || x < gutter) {
          pen = false;
          continue;
        }
        const py = y(frequencyToMidi(s.frequency));
        if (pen) ctx.lineTo(x, py);
        else ctx.moveTo(x, py);
        pen = true;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [history]);

  return (
    <div className="trace">
      <canvas ref={canvasRef} aria-label="Biểu đồ cao độ giọng hát trong 6 giây gần nhất" />
      {!active && <p className="trace-hint">Đường giọng của bạn sẽ chạy ở đây</p>}
    </div>
  );
}
