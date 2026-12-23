import { midiToFrequency, type TimedNote } from "@vibra/pitch-core";
import { TONE_VOLUME, createTone } from "./tone";

const FADE_S = 0.02;

/** Schedule the whole melody on one oscillator, its first beat at context time `t0`. */
export function playGuide(context: AudioContext, notes: TimedNote[], t0: number): GainNode {
  const oscillator = createTone(context);
  const envelope = context.createGain();
  const volume = context.createGain();
  envelope.gain.setValueAtTime(0, context.currentTime);
  for (const n of notes) {
    const start = t0 + n.startMs / 1000;
    const end = t0 + n.endMs / 1000;
    const fade = Math.min(FADE_S, (end - start) / 3);
    oscillator.frequency.setValueAtTime(midiToFrequency(n.midi), start);
    // Down to silence at both ends, so a repeated note is heard twice.
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(TONE_VOLUME, start + fade);
    envelope.gain.setValueAtTime(TONE_VOLUME, end - fade);
    envelope.gain.linearRampToValueAtTime(0, end);
  }
  oscillator.connect(envelope).connect(volume).connect(context.destination);
  oscillator.start();
  oscillator.stop(t0 + notes.at(-1)!.endMs / 1000 + 0.1);
  return volume;
}
