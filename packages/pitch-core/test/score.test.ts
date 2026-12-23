import { describe, expect, it } from "vitest";
import song from "../songs/frere-jacques.json";
import { melodyTimeline, midiToFrequency, parseMelody, scoreSinging, type SungSample, type TimedNote } from "../src";

const notes = melodyTimeline(parseMelody(song));
const FRAME = 1000 / 60;

/** Sing the notes with a delay; `pitch` returns the sung MIDI pitch, or null for silence. */
function perform(delay: number, pitch: (note: TimedNote, t: number, index: number) => number | null, frame = FRAME): SungSample[] {
  const out: SungSample[] = [];
  const end = notes.at(-1)!.endMs + 1000;
  for (let time = -1000; time < end; time += frame) {
    const i = notes.findIndex((n) => time - delay >= n.startMs && time - delay < n.endMs);
    const p = i < 0 ? null : pitch(notes[i]!, time - delay - notes[i]!.startMs, i);
    out.push({ time, frequency: p === null ? null : midiToFrequency(p) });
  }
  return out;
}

describe("scoreSinging", () => {
  it.each([0, 100, 250])("gives full marks to a perfect take that arrives %i ms late, and finds the delay", (delay) => {
    const r = scoreSinging(notes, perform(delay, (n) => n.midi));
    expect(r.score).toBe(100);
    expect(r).toMatchObject({ hits: 32, total: 32, tendencyCents: 0 });
    expect(Math.abs(r.delayMs - delay)).toBeLessThanOrEqual(20);
  });

  it("does not depend on the frame rate", () => {
    for (const fps of [30, 60, 144]) expect(scoreSinging(notes, perform(100, (n) => n.midi, 1000 / fps)).score).toBe(100);
  });

  it("gives nothing for silence or an empty take", () => {
    for (const take of [[], perform(0, () => null)]) {
      expect(scoreSinging(notes, take)).toMatchObject({ score: 0, hits: 0, tendencyCents: null });
    }
  });

  it("accepts another octave, and brief octave glitches", () => {
    expect(scoreSinging(notes, perform(100, (n) => n.midi - 12)).score).toBe(100);
    expect(scoreSinging(notes, perform(100, (n, t) => n.midi + (t < 60 ? 12 : 0))).score).toBe(100);
  });

  it("forgives consonants and vibrato", () => {
    const r = scoreSinging(notes, perform(100, (n, t) => (t < 70 ? null : n.midi + 0.4 * Math.sin((2 * Math.PI * 5.5 * t) / 1000))));
    expect(r.score).toBeGreaterThanOrEqual(97);
  });

  it("drops as the singer gets further off, and says which way", () => {
    const at = (off: number) => scoreSinging(notes, perform(100, (n) => n.midi + off));
    const scores = [0, -0.6, -0.9, -1.5].map((off) => at(off).score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(new Set(scores).size).toBe(4);
    expect(at(-0.6).tendencyCents).toBe(-60);
    expect(at(0.6).tendencyCents).toBe(60);
  });

  it("does not reward droning on one note", () => {
    expect(scoreSinging(notes, perform(100, () => 60)).score).toBeLessThan(50);
    // A pitch that is not in the song at all.
    expect(scoreSinging(notes, perform(100, () => 61.5)).score).toBeLessThan(10);
  });

  it("points at the phrase that went wrong", () => {
    const r = scoreSinging(notes, perform(100, (n, _t, i) => (i >= 8 && i < 16 ? n.midi + 3 : n.midi)));
    expect(r.phrases).toHaveLength(4);
    expect(r.phrases[0]).toMatchObject({ score: 100, lyric: "Frère Jacques Frère Jacques" });
    expect(r.phrases[1]!.score).toBeLessThan(40);
    expect(r.phrases[2]!.score).toBe(100);
  });
});
