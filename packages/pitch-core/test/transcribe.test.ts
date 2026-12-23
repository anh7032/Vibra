import { describe, expect, it } from "vitest";
import { MelodyError, midiToFrequency, parseMelody, transcribe, type SungSample } from "../src";

const FRAME = 1000 / 60;
type Piece = { ms: number; at: number | null | ((t: number) => number) };

/** Pieces of singing, sampled at 60 fps. `at` is a MIDI pitch, a pitch over time (ms), or silence. */
function sing(...pieces: Piece[]): SungSample[] {
  const out: SungSample[] = [];
  let time = 5000;
  for (const { ms, at } of pieces) {
    for (let t = 0; t < ms; t += FRAME) {
      const pitch = typeof at === "function" ? at(t) : at;
      out.push({ time, frequency: pitch === null ? null : midiToFrequency(pitch) });
      time += FRAME;
    }
  }
  return out;
}
const pitches = (s: SungSample[]) => transcribe(s, "x").notes.map((n) => n.midi);

describe("transcribe", () => {
  it("finds pitch, start and length of each note", () => {
    const melody = transcribe(sing({ ms: 500, at: null }, { ms: 500, at: 60 }, { ms: 1000, at: 64 }, { ms: 300, at: null }, { ms: 500, at: 62 }), "Bài");
    expect(parseMelody(melody).title).toBe("Bài");
    expect(melody.notes.map((n) => n.midi)).toEqual([60, 64, 62]);
    [0, 0.5, 1.8].forEach((start, i) => expect(Math.abs(melody.notes[i]!.start - start)).toBeLessThan(0.05));
    [0.5, 1, 0.5].forEach((d, i) => expect(Math.abs(melody.notes[i]!.duration - d)).toBeLessThan(0.05));
  });

  it("splits the same note sung twice", () => {
    expect(pitches(sing({ ms: 400, at: 60 }, { ms: 100, at: null }, { ms: 400, at: 60 }))).toEqual([60, 60]);
  });

  it("keeps vibrato as one note", () => {
    expect(pitches(sing({ ms: 1500, at: (t) => 60 + 0.8 * Math.sin((2 * Math.PI * 5.5 * t) / 1000) }))).toEqual([60]);
  });

  it("does not turn a slide into extra notes", () => {
    expect(pitches(sing({ ms: 500, at: 60 }, { ms: 120, at: (t) => 60 + (7 * t) / 120 }, { ms: 500, at: 67 }))).toEqual([60, 67]);
  });

  it("ignores a one-frame octave jump", () => {
    expect(pitches(sing({ ms: 400, at: 60 }, { ms: 30, at: 72 }, { ms: 400, at: 60 }))).toEqual([60]);
  });

  it("follows a singer who is steadily off concert pitch", () => {
    const scale = [60, 62, 64, 65, 67];
    for (const off of [-0.4, 0.4]) {
      const heard = pitches(sing(...scale.map((n) => ({ ms: 400, at: n + off }))));
      expect(heard.map((n) => n - heard[0]!)).toEqual([0, 2, 4, 5, 7]);
    }
  });

  it("ends the note when the capture stalls", () => {
    const first = sing({ ms: 400, at: 60 });
    const later = first.map((s) => ({ ...s, time: s.time + 5000 }));
    expect(transcribe([...first, ...later], "x").notes).toHaveLength(2);
  });

  it.each([
    ["no samples", []],
    ["silence", sing({ ms: 1000, at: null })],
    ["a single blip", sing({ ms: 60, at: 60 })],
  ])("says so when there is nothing to use: %s", (_n, samples) => {
    expect(() => transcribe(samples, "x")).toThrow(MelodyError);
  });
});
