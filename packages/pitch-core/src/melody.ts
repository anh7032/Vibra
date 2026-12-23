/**
 * `vibra-melody/1`: the reference melody of a song, as JSON.
 *
 * Notes are written in beats, so a song can be typed by hand from sheet music
 * and slowed down by changing one number. One voice only: notes never overlap.
 */

export const MELODY_FORMAT = "vibra-melody/1";

export interface MelodyNote {
  /** Beats from the start of the song. */
  start: number;
  /** Length in beats. */
  duration: number;
  /** MIDI note number, 60 = C4. */
  midi: number;
  /** Syllable sung on this note. A trailing "-" means the word goes on. */
  lyric?: string;
}

export interface Melody {
  format: typeof MELODY_FORMAT;
  title: string;
  /** Beats per minute. */
  tempo: number;
  /** Who wrote it, e.g. "French folk song". */
  credit?: string;
  /** Why it may be shared, e.g. "Public domain". */
  license?: string;
  notes: MelodyNote[];
}

/** A note placed on the clock. */
export interface TimedNote {
  startMs: number;
  endMs: number;
  midi: number;
  lyric: string;
}

/** Far above any real song; stops a broken file from freezing the app. */
const MAX_NOTES = 10_000;
/** Rounding slack for beats such as 1/3. */
const OVERLAP_SLACK = 1e-3;

/** The file is not a valid melody. The message says where and why. */
export class MelodyError extends Error {
  override name = "MelodyError";
}

function record(value: unknown, where: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new MelodyError(`${where} must be an object`);
  }
  return value as Record<string, unknown>;
}

function number(value: unknown, where: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new MelodyError(`${where} must be a number from ${min} to ${max}`);
  }
  return value;
}

function text(value: unknown, where: string): string {
  if (typeof value !== "string" || value.trim() === "") throw new MelodyError(`${where} must be non-empty text`);
  return value;
}

/** Check untrusted data (already JSON-parsed) and return it as a melody. Throws `MelodyError`. */
export function parseMelody(data: unknown): Melody {
  const o = record(data, "melody");
  if (o.format !== MELODY_FORMAT) throw new MelodyError(`format must be "${MELODY_FORMAT}"`);
  if (!Array.isArray(o.notes) || o.notes.length === 0) throw new MelodyError("notes must be a non-empty list");
  if (o.notes.length > MAX_NOTES) throw new MelodyError(`notes must have at most ${MAX_NOTES} entries`);

  let end = 0;
  const notes = o.notes.map((raw: unknown, i): MelodyNote => {
    const where = `notes[${i}]`;
    const n = record(raw, where);
    const start = number(n.start, `${where}.start`, 0, 100_000);
    const duration = number(n.duration, `${where}.duration`, 0.01, 1000);
    const midi = number(n.midi, `${where}.midi`, 0, 127);
    if (!Number.isInteger(midi)) throw new MelodyError(`${where}.midi must be a whole number`);
    if (start < end - OVERLAP_SLACK) throw new MelodyError(`${where} starts before the previous note ends`);
    end = start + duration;
    return { start, duration, midi, ...(n.lyric === undefined ? {} : { lyric: text(n.lyric, `${where}.lyric`) }) };
  });

  return {
    format: MELODY_FORMAT,
    title: text(o.title, "title"),
    tempo: number(o.tempo, "tempo", 20, 400),
    ...(o.credit === undefined ? {} : { credit: text(o.credit, "credit") }),
    ...(o.license === undefined ? {} : { license: text(o.license, "license") }),
    notes,
  };
}

/** Convert beats to milliseconds from the start of the song. */
export function melodyTimeline(melody: Melody): TimedNote[] {
  const beat = 60_000 / melody.tempo;
  return melody.notes.map((n) => ({
    startMs: n.start * beat,
    endMs: (n.start + n.duration) * beat,
    midi: n.midi,
    lyric: n.lyric ?? "",
  }));
}

/** Move the whole song by octaves until it fits `low`..`high`, or return null if it is too wide. */
export function fitRange(melody: Melody, low: number, high: number): Melody | null {
  const pitches = melody.notes.map((n) => n.midi);
  const lowest = pitches.reduce((a, b) => Math.min(a, b));
  const highest = pitches.reduce((a, b) => Math.max(a, b));
  let shift = 0;
  while (lowest + shift < low) shift += 12;
  while (highest + shift > high) shift -= 12;
  if (lowest + shift < low) return null;
  return shift === 0 ? melody : { ...melody, notes: melody.notes.map((n) => ({ ...n, midi: n.midi + shift })) };
}
