import { useEffect, useRef, useState } from "react";

const NOTES = [
  { label: "Đô3", frequency: 130.81 },
  { label: "Son3", frequency: 196 },
  { label: "Đô4", frequency: 261.63 },
  { label: "Mi4", frequency: 329.63 },
  { label: "La4", frequency: 440 },
  { label: "Đô5", frequency: 523.25 },
] as const;

const FADE_SECONDS = 0.02;
/**
 * Harmonic levels (fundamental first). A bare sine below ~250 Hz is close to
 * silent on laptop speakers; overtones like a plucked string's make every note
 * audible while the pitch stays the fundamental.
 */
const HARMONICS = [1, 0.6, 0.4, 0.25, 0.15, 0.1];
const VOLUME = 0.2;

interface Tone {
  oscillator: OscillatorNode;
  gain: GainNode;
}

export function ReferenceTone() {
  const [playing, setPlaying] = useState<number | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const toneRef = useRef<Tone | null>(null);

  const stop = () => {
    const context = contextRef.current;
    const tone = toneRef.current;
    toneRef.current = null;
    setPlaying(null);
    if (!context || !tone) return;

    const now = context.currentTime;
    tone.gain.gain.cancelScheduledValues(now);
    tone.gain.gain.setValueAtTime(tone.gain.gain.value, now);
    tone.gain.gain.linearRampToValueAtTime(0, now + FADE_SECONDS);
    tone.oscillator.stop(now + FADE_SECONDS);
    tone.oscillator.onended = () => {
      tone.oscillator.disconnect();
      tone.gain.disconnect();
    };
  };

  const play = (frequency: number) => {
    let context = contextRef.current;
    if (!context || context.state === "closed") {
      context = new AudioContext();
      contextRef.current = context;
    }
    void context.resume();

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const imag = new Float32Array([0, ...HARMONICS]);
    oscillator.setPeriodicWave(context.createPeriodicWave(new Float32Array(imag.length), imag));
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(VOLUME, context.currentTime + FADE_SECONDS);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();

    toneRef.current = { oscillator, gain };
    setPlaying(frequency);
  };

  const toggle = (frequency: number) => {
    if (playing === frequency) {
      stop();
      return;
    }
    stop();
    play(frequency);
  };

  useEffect(
    () => () => {
      const tone = toneRef.current;
      toneRef.current = null;
      tone?.oscillator.stop();
      tone?.oscillator.disconnect();
      tone?.gain.disconnect();
      void contextRef.current?.close();
      contextRef.current = null;
    },
    [],
  );

  return (
    <section className="reference">
      <h2 className="reference-title">Phát nốt chuẩn (để thử app trên điện thoại)</h2>
      <div className="reference-row" role="group" aria-label="Phát nốt chuẩn">
        {NOTES.map((note) => (
          <button
            key={note.frequency}
            type="button"
            className="btn btn-ghost reference-note"
            aria-pressed={playing === note.frequency}
            onClick={() => toggle(note.frequency)}
          >
            {note.label}
          </button>
        ))}
        <button type="button" className="btn btn-ghost reference-note" onClick={stop}>
          Dừng phát
        </button>
      </div>
    </section>
  );
}
