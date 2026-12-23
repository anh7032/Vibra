import { describe, expect, it } from "vitest";
import { MelodyError, fitRange, melodyTimeline, parseMelody, readMidi } from "../src";

const chars = (s: string) => [...new TextEncoder().encode(s)];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const varint = (n: number) => (n < 128 ? [n] : [(n >> 7) | 128, n & 127]);
const meta = (kind: number, data: number[], delta = 0) => [...varint(delta), 0xff, kind, ...varint(data.length), ...data];
const name = (s: string) => meta(3, chars(s));
const lyric = (s: string) => meta(5, chars(s));
const tempo = (us: number, delta = 0) => meta(0x51, u32(us).slice(1), delta);
const on = (delta: number, midi: number, channel = 0) => [...varint(delta), 0x90 | channel, midi, 90];
const off = (delta: number, midi: number, channel = 0) => [...varint(delta), 0x80 | channel, midi, 0];
const track = (...events: number[][]) => {
  const data = [...events.flat(), 0, 0xff, 0x2f, 0];
  return [...chars("MTrk"), ...u32(data.length), ...data];
};
/** 100 ticks per beat. */
const file = (tracks: number[][], format = 1, division = 100) =>
  new Uint8Array([...chars("MThd"), ...u32(6), 0, format, 0, tracks.length, division >> 8, division & 255, ...tracks.flat()]);
const timeline = (bytes: Uint8Array) => melodyTimeline(readMidi(bytes, "x")[0]!.melody);

describe("readMidi", () => {
  it("reads notes, tempo and Vietnamese lyrics, starting at the first note", () => {
    const bytes = file([track(tempo(600_000), lyric("bỏ"), lyric("Một"), on(0, 60), off(100, 60), lyric("hai"), on(0, 62), off(50, 62))]);
    const [part] = readMidi(bytes, "Bài");
    expect(part!.melody).toMatchObject({ title: "Bài", tempo: 100 });
    expect(parseMelody(part!.melody).notes).toEqual([
      { start: 0, duration: 1, midi: 60, lyric: "Một" },
      { start: 1, duration: 0.5, midi: 62, lyric: "hai" },
    ]);
  });

  it("trims a long intro", () => {
    expect(timeline(file([track(on(1000, 60), off(100, 60))]))[0]!.startMs).toBe(0);
  });

  it("understands running status and note-on with zero velocity as note-off", () => {
    const bytes = file([track([0, 0x90, 60, 90], [100, 60, 0], [0, 64, 90], [100, 64, 0])]);
    expect(timeline(bytes)).toMatchObject([
      { startMs: 0, endMs: 500, midi: 60 },
      { startMs: 500, endMs: 1000, midi: 64 },
    ]);
  });

  it("follows tempo changes, even when they sit in another track", () => {
    const bytes = file([track(tempo(500_000), tempo(1_000_000, 100)), track(on(0, 60), off(100, 60), on(0, 62), off(100, 62))]);
    const notes = timeline(bytes);
    expect(notes[0]!.endMs).toBeCloseTo(500);
    expect(notes[1]!.endMs).toBeCloseTo(1500);
  });

  it("puts the vocal part first, skips drums, and tells same-named parts apart", () => {
    const chord = track(name("Piano"), on(0, 60), on(0, 64), on(0, 67), off(100, 60), off(0, 64), off(0, 67));
    const drums = track(name("Drums"), on(0, 38, 9), off(100, 38, 9));
    const vocal = track(name("Vocal"), on(0, 65, 3), off(100, 65, 3));
    expect(readMidi(file([chord, drums, vocal]), "x").map((p) => p.name)).toEqual(["Vocal", "Piano"]);
    const twins = track(name("Synth"), on(0, 60, 0), off(100, 60, 0), on(0, 62, 1), off(100, 62, 1));
    expect(readMidi(file([twins]), "x").map((p) => p.name).sort()).toEqual(["Synth (1)", "Synth (2)"]);
  });

  it("keeps the top note of a chord and never overlaps", () => {
    const bytes = file([track(on(0, 60), on(0, 67), on(50, 72), off(50, 67), off(0, 60), off(50, 72))]);
    const melody = readMidi(bytes, "x")[0]!.melody;
    expect(parseMelody(melody).notes.map((n) => n.midi)).toEqual([67, 72]);
  });

  it.each([
    ["an empty file", new Uint8Array(), "not a MIDI file"],
    ["another kind of file", new Uint8Array(chars("ID3 this is an mp3 file")), "not a MIDI file"],
    ["format 2", file([track(on(0, 60), off(100, 60))], 2), "format 2"],
    ["video-frame timing", file([track(on(0, 60))], 1, 0xe728), "video frames"],
    ["only drums", file([track(on(0, 38, 9), off(100, 38, 9))]), "no notes"],
  ])("rejects %s", (_n, bytes, message) => {
    expect(() => readMidi(bytes, "x")).toThrow(MelodyError);
    expect(() => readMidi(bytes, "x")).toThrow(message);
  });

  it("never crashes or hangs on a file cut off or damaged anywhere", () => {
    const good = file([track(tempo(500_000), name("Vocal"), lyric("la"), on(0, 60), off(100, 60), on(0, 62), off(100, 62))]);
    const attempt = (bytes: Uint8Array) => {
      try {
        parseMelody(readMidi(bytes, "x")[0]!.melody);
      } catch (e) {
        expect(e).toBeInstanceOf(MelodyError);
      }
    };
    for (let n = 0; n < good.length; n++) attempt(good.slice(0, n));
    for (let i = 0; i < good.length; i++)
      for (const v of [0, 0x7f, 0x80, 0xf0, 0xff]) attempt(good.map((b, k) => (k === i ? v : b)));
  });
});

describe("fitRange", () => {
  const song = (...midi: number[]) =>
    parseMelody({ format: "vibra-melody/1", title: "x", tempo: 60, notes: midi.map((m, i) => ({ start: i, duration: 1, midi: m })) });
  const pitches = (m: ReturnType<typeof fitRange>) => m?.notes.map((n) => n.midi);
  it("moves by whole octaves only when needed", () => {
    expect(pitches(fitRange(song(60, 64), 40, 84))).toEqual([60, 64]);
    expect(pitches(fitRange(song(90, 94), 40, 84))).toEqual([78, 82]);
    expect(pitches(fitRange(song(30, 35), 40, 84))).toEqual([42, 47]);
    expect(fitRange(song(20, 100), 40, 84)).toBeNull();
  });
});
