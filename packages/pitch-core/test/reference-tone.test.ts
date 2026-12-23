import { describe, expect, it } from "vitest";
import { detectPitch, noteInfo } from "../src";

const SR = 48000;
// Same overtone mix as the web app's reference tone player.
const HARMONICS = [1, 0.6, 0.4, 0.25, 0.15, 0.1];

function referenceTone(frequency: number, length = 2048): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    let v = 0;
    HARMONICS.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * frequency * (k + 1) * i) / SR)));
    out[i] = 0.2 * v;
  }
  return out;
}

describe("reference tones", () => {
  it.each([
    ["Đô", 3, 130.81],
    ["Son", 3, 196],
    ["Đô", 4, 261.63],
    ["Mi", 4, 329.63],
    ["La", 4, 440],
    ["Đô", 5, 523.25],
  ] as const)("a %s%i tone reads as that note", (solfege, octave, f) => {
    const estimate = detectPitch(referenceTone(f), SR)!;
    const note = noteInfo(estimate.frequency);
    expect(note.solfege).toBe(solfege);
    expect(note.octave).toBe(octave);
    expect(Math.abs(note.cents)).toBeLessThan(5);
  });
});
