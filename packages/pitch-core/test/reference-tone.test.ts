import { describe, expect, it } from "vitest";
import { centsBetween, detectPitch, noteInfo, rms } from "../src";
import { rumble } from "./signals";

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

describe("reference tones in a room with rumble", () => {
  // Seen on a real phone: A4 read as 440/3 and 440/4 Hz whenever the room was noisy.
  it.each([130.81, 196, 261.63, 329.63, 440, 523.25])("%f Hz is not mistaken for a lower note", (f) => {
    const tone = referenceTone(f);
    const toneLevel = 0.016; // -36 dBFS, what the phone measured
    const gain = toneLevel / rms(tone);
    let right = 0;
    let wrong = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const room = rumble(tone.length, toneLevel * 0.7, seed);
      const estimate = detectPitch(tone.map((v, i) => v * gain + room[i]!), SR);
      if (!estimate || estimate.clarity <= 0.7) continue;
      if (Math.abs(centsBetween(estimate.frequency, f)) < 50) right++;
      else wrong++;
    }
    expect(right).toBeGreaterThanOrEqual(27);
    expect(wrong).toBeLessThanOrEqual(1);
  });
});
