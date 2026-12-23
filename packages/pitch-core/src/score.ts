/** Compare a sung pitch line with the song's notes. */
import type { TimedNote } from "./melody";
import { frequencyToMidi } from "./notes";
import type { SungSample } from "./transcribe";

/** Within this many cents a sample counts fully; past `MISS_CENTS` it counts nothing. */
const PERFECT_CENTS = 40;
const MISS_CENTS = 120;
/** Only the best-sung part of a note counts, this share of it: breaths, consonants and glitches are not mistakes. */
const FULL_SHARE = 0.7;
/** A note counts as hit from this score on. */
const HIT = 0.6;
/** One sample never stands for more time than this, so gaps in the capture earn nothing. */
const MAX_SAMPLE_MS = 50;
/** Search range for how late the voice arrives (sound output, microphone, analysis). */
const MIN_DELAY_MS = -50;
const MAX_DELAY_MS = 300;
const DELAY_STEP_MS = 10;
/** Round trip measured on real devices; breaks ties. */
const TYPICAL_DELAY_MS = 105;
/** A phrase ends at a rest this long, or after `PHRASE_NOTES` notes. */
const REST_MS = 300;
const PHRASE_NOTES = 8;

export interface PhraseScore {
  startMs: number;
  endMs: number;
  /** Its syllables, or "" when the song has none. */
  lyric: string;
  /** 0..100 */
  score: number;
}

export interface SongScore {
  /** 0..100 */
  score: number;
  /** Notes sung well enough, out of `total`. */
  hits: number;
  total: number;
  /** Typical error on the notes that were close, in cents: negative = flat. Null if none were. */
  tendencyCents: number | null;
  /** The delay that was found and removed, in ms. */
  delayMs: number;
  phrases: PhraseScore[];
}

interface Voiced {
  time: number;
  duration: number;
  pitch: number;
}

/** Distance in cents to the nearest octave of the note: men and women sing the same song. */
function foldedCents(pitch: number, midi: number): number {
  const d = pitch - midi;
  return (d - 12 * Math.round(d / 12)) * 100;
}

function credit(cents: number): number {
  return Math.max(0, Math.min(1, (MISS_CENTS - Math.abs(cents)) / (MISS_CENTS - PERFECT_CENTS)));
}

/** Calls `visit` for every sample that falls inside a note once `delay` is removed. */
function match(notes: TimedNote[], voiced: Voiced[], delay: number, visit: (note: number, s: Voiced, cents: number) => void) {
  let i = 0;
  for (const s of voiced) {
    const time = s.time - delay;
    while (i < notes.length && notes[i]!.endMs <= time) i++;
    if (i === notes.length) return;
    if (time >= notes[i]!.startMs) visit(i, s, foldedCents(s.pitch, notes[i]!.midi));
  }
}

/**
 * Score a performance. Sample times are in ms from the song's first beat, on
 * the same clock as the notes. The delay between hearing and capturing changes
 * every time audio is opened, so the one that fits this performance best is
 * found here rather than stored.
 */
export function scoreSinging(notes: TimedNote[], samples: SungSample[]): SongScore {
  const voiced: Voiced[] = [];
  samples.forEach((s, i) => {
    if (s.frequency === null) return;
    const next = samples[i + 1]?.time ?? s.time;
    voiced.push({ time: s.time, duration: Math.min(MAX_SAMPLE_MS, next - s.time), pitch: frequencyToMidi(s.frequency) });
  });

  let delayMs = TYPICAL_DELAY_MS;
  let most = 0;
  for (let delay = MIN_DELAY_MS; delay <= MAX_DELAY_MS; delay += DELAY_STEP_MS) {
    let sum = 0;
    match(notes, voiced, delay, (_n, s, cents) => (sum += credit(cents) * s.duration));
    const closer = Math.abs(delay - TYPICAL_DELAY_MS) < Math.abs(delayMs - TYPICAL_DELAY_MS);
    if (sum > most + 1e-6 || (sum > 0 && Math.abs(sum - most) <= 1e-6 && closer)) {
      most = sum;
      delayMs = delay;
    }
  }

  const sung = notes.map((): { credit: number; duration: number }[] => []);
  const close: number[] = [];
  match(notes, voiced, delayMs, (n, s, cents) => {
    sung[n]!.push({ credit: credit(cents), duration: s.duration });
    if (Math.abs(cents) < MISS_CENTS) close.push(cents);
  });
  const length = (n: TimedNote) => n.endMs - n.startMs;
  const share = notes.map((n, i) => {
    const needed = FULL_SHARE * length(n);
    let left = needed;
    let earned = 0;
    for (const s of sung[i]!.sort((a, b) => b.credit - a.credit)) {
      const used = Math.min(left, s.duration);
      earned += s.credit * used;
      left -= used;
    }
    return earned / needed;
  });

  /** Average over notes `from`..`to`, longer notes weighing more. */
  const average = (from: number, to: number): number => {
    let sum = 0;
    let weight = 0;
    for (let i = from; i < to; i++) {
      sum += share[i]! * length(notes[i]!);
      weight += length(notes[i]!);
    }
    return weight === 0 ? 0 : Math.round((100 * sum) / weight);
  };

  const phrases: PhraseScore[] = [];
  for (let from = 0, i = 1; i <= notes.length; i++) {
    const over = i === notes.length || i - from >= PHRASE_NOTES || notes[i]!.startMs - notes[i - 1]!.endMs >= REST_MS;
    if (!over) continue;
    const part = notes.slice(from, i);
    // "Jac-" + "ques" is one word.
    const lyric = part.map((n) => n.lyric).filter(Boolean).join(" ").replace(/- /g, "").replace(/-$/, "");
    phrases.push({ startMs: part[0]!.startMs, endMs: part.at(-1)!.endMs, lyric, score: average(from, i) });
    from = i;
  }

  close.sort((a, b) => a - b);
  return {
    score: average(0, notes.length),
    hits: share.filter((s) => s >= HIT).length,
    total: notes.length,
    tendencyCents: close.length === 0 ? null : Math.round(close[Math.floor(close.length / 2)]!),
    delayMs,
    phrases,
  };
}
