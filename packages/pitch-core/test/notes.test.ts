import { describe, expect, it } from "vitest";
import { centsBetween, frequencyToMidi, midiToFrequency, noteInfo } from "../src/notes";
import { MedianSmoother } from "../src/smoothing";

describe("notes", () => {
  it("maps A4 = 440 Hz to MIDI 69", () => {
    expect(frequencyToMidi(440)).toBeCloseTo(69, 6);
    expect(midiToFrequency(60)).toBeCloseTo(261.6256, 3);
  });

  it("names notes in letters and Vietnamese solfège", () => {
    expect(noteInfo(440)).toMatchObject({ letter: "A", solfege: "La", octave: 4, midi: 69 });
    expect(noteInfo(261.63)).toMatchObject({ letter: "C", solfege: "Đô", octave: 4 });
    expect(noteInfo(392)).toMatchObject({ letter: "G", solfege: "Son", octave: 4 });
    expect(noteInfo(130.81)).toMatchObject({ letter: "C", octave: 3 });
  });

  it("reports cents off the nearest note", () => {
    expect(noteInfo(440 * 2 ** (20 / 1200)).cents).toBeCloseTo(20, 3);
    expect(noteInfo(440 * 2 ** (-30 / 1200)).cents).toBeCloseTo(-30, 3);
  });

  it("measures an octave as 1200 cents", () => {
    expect(centsBetween(880, 440)).toBeCloseTo(1200, 6);
  });

  it("names the lowest and highest notes the app uses", () => {
    expect(noteInfo(82.41)).toMatchObject({ letter: "E", solfege: "Mi", octave: 2, midi: 40 });
    expect(noteInfo(1046.5)).toMatchObject({ letter: "C", solfege: "Đô", octave: 6, midi: 84 });
  });

  it("keeps cents within [-50, 50] from 80 to 1000 Hz", () => {
    const frequencies = Array.from({ length: 200 }, (_, i) => 80 + (i * 920) / 199);
    for (const frequency of frequencies) {
      const { cents } = noteInfo(frequency);
      expect(cents).toBeGreaterThanOrEqual(-50);
      expect(cents).toBeLessThanOrEqual(50);
    }
  });

  it("tunes A4 to 442 Hz when asked", () => {
    const info = noteInfo(442, 442);
    expect(info).toMatchObject({ letter: "A", solfege: "La", octave: 4, midi: 69 });
    expect(info.cents).toBeCloseTo(0, 6);
  });

  it("names sharp notes in letters and Vietnamese solfège", () => {
    expect(noteInfo(466.16)).toMatchObject({ letter: "A#", solfege: "La#", octave: 4, midi: 70 });
    expect(noteInfo(277.18)).toMatchObject({ letter: "C#", solfege: "Đô#", octave: 4, midi: 61 });
  });
});

describe("MedianSmoother", () => {
  it("drops a one-frame octave jump", () => {
    const s = new MedianSmoother(5);
    [220, 221, 440, 219].forEach((v) => s.push(v));
    expect(s.push(220)).toBe(220);
  });

  it("holds the last pitch through a short dropout, then lets go", () => {
    const s = new MedianSmoother(3, 2);
    s.push(220);
    expect(s.push(null)).toBe(220);
    expect(s.push(null)).toBe(220);
    expect(s.push(null)).toBeNull();
    expect(s.push(300)).toBe(300);
  });

  it("does not invent a pitch when nothing was sung yet", () => {
    const s = new MedianSmoother(3, 5);
    expect(s.push(null)).toBeNull();
  });

  it("resets on silence", () => {
    const s = new MedianSmoother(3);
    s.push(100);
    expect(s.push(null)).toBeNull();
    expect(s.push(300)).toBe(300);
  });

  it("returns the median of three values and starts over after reset", () => {
    const s = new MedianSmoother(3);
    s.push(100);
    s.push(200);
    expect(s.push(300)).toBe(200);
    s.reset();
    expect(s.push(50)).toBe(50);
  });
});
