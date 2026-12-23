import { describe, expect, it } from "vitest";
import song from "../songs/frere-jacques.json";
import { MelodyError, melodyTimeline, parseMelody } from "../src";

const valid = () => ({
  format: "vibra-melody/1",
  title: "Test",
  tempo: 120,
  notes: [
    { start: 0, duration: 1, midi: 60, lyric: "la" },
    { start: 2, duration: 0.5, midi: 62 },
  ] as Record<string, unknown>[],
});

describe("parseMelody", () => {
  it("accepts a valid melody and drops unknown fields", () => {
    expect(parseMelody({ ...valid(), extra: 1 })).toEqual(valid());
  });

  it.each([
    ["not an object", null, "melody"],
    ["a list", [], "melody"],
    ["another format", { ...valid(), format: "vibra-melody/2" }, "format"],
    ["no title", { ...valid(), title: " " }, "title"],
    ["zero tempo", { ...valid(), tempo: 0 }, "tempo"],
    ["tempo as text", { ...valid(), tempo: "120" }, "tempo"],
    ["no notes", { ...valid(), notes: [] }, "notes"],
    ["too many notes", { ...valid(), notes: Array(10_001).fill({}) }, "at most"],
    ["a null note", { ...valid(), notes: [null] }, "notes[0]"],
    ["a negative start", { ...valid(), notes: [{ start: -1, duration: 1, midi: 60 }] }, "notes[0].start"],
    ["a zero-length note", { ...valid(), notes: [{ start: 0, duration: 0, midi: 60 }] }, "notes[0].duration"],
    ["a pitch between keys", { ...valid(), notes: [{ start: 0, duration: 1, midi: 60.5 }] }, "whole number"],
    ["NaN", { ...valid(), notes: [{ start: NaN, duration: 1, midi: 60 }] }, "notes[0].start"],
    ["a lyric that is not text", { ...valid(), notes: [{ start: 0, duration: 1, midi: 60, lyric: 5 }] }, "lyric"],
  ])("rejects %s and says where", (_name, data, message) => {
    expect(() => parseMelody(data)).toThrow(MelodyError);
    expect(() => parseMelody(data)).toThrow(message);
  });

  it("rejects overlapping or unsorted notes, but allows rounded triplets", () => {
    const notes = (...starts: number[]) => starts.map((start) => ({ start, duration: 0.3334, midi: 60 }));
    expect(() => parseMelody({ ...valid(), notes: notes(0, 0.2) })).toThrow("notes[1] starts before");
    expect(() => parseMelody({ ...valid(), notes: notes(1, 0) })).toThrow("notes[1] starts before");
    expect(parseMelody({ ...valid(), notes: notes(0, 0.3333, 0.6667) }).notes).toHaveLength(3);
  });
});

describe("melodyTimeline", () => {
  it("turns beats into milliseconds", () => {
    expect(melodyTimeline(parseMelody(valid()))).toEqual([
      { startMs: 0, endMs: 500, midi: 60, lyric: "la" },
      { startMs: 1000, endMs: 1250, midi: 62, lyric: "" },
    ]);
  });
});

describe("the sample song", () => {
  it("is valid and fills its eight bars of four beats", () => {
    const melody = parseMelody(song);
    const last = melody.notes.at(-1)!;
    expect(last.start + last.duration).toBe(32);
    expect(melody.license).toBe("Public domain");
    expect(melody.notes.every((n) => n.lyric)).toBe(true);
  });
});
