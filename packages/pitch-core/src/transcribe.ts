/** Turn a sung pitch line into the notes of a melody. */
import { MELODY_FORMAT, MelodyError, type Melody, type MelodyNote } from "./melody";
import { frequencyToMidi } from "./notes";

export interface SungSample {
  /** Milliseconds on any steady clock. */
  time: number;
  /** Hz, or null when nothing is sung. */
  frequency: number | null;
}

/** A pitch must last this long to become a new note; slides and glitches do not. */
const SETTLE_MS = 70;
/** Shorter notes are dropped. */
const MIN_NOTE_MS = 100;
/** How far (in semitones) a voice may wander, vibrato included, and still be on the same note. */
const WANDER = 0.7;
/** Samples further apart than this mean the capture stalled, so the note is over. */
const STALL_MS = 200;

interface Segment {
  start: number;
  end: number;
  pitches: number[];
}

function median(values: number[]): number {
  return [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!;
}

/** How far the singer sits from A4 = 440 Hz tuning, in semitones (-0.5..0.5). */
function tuningOffset(pitches: number[]): number {
  let x = 0;
  let y = 0;
  for (const p of pitches) {
    x += Math.cos(2 * Math.PI * p);
    y += Math.sin(2 * Math.PI * p);
  }
  return Math.atan2(y, x) / (2 * Math.PI);
}

/**
 * Find the notes in a recording. People sing between the piano keys, so pitches
 * are measured against the singer's own tuning before snapping to whole notes.
 * The result starts at the first note, with one beat per second.
 * Throws `MelodyError` when nothing was sung.
 */
export function transcribe(samples: SungSample[], title: string): Melody {
  const sung = samples.flatMap((s) => (s.frequency === null ? [] : [frequencyToMidi(s.frequency)]));
  const offset = tuningOffset(sung);

  const segments: Segment[] = [];
  let current: Segment | null = null;
  // A pitch that left the current note and has not lasted long enough yet.
  let candidate: Segment | null = null;
  let previous = -Infinity;
  const center = (s: Segment) => Math.round(median(s.pitches.slice(0, 15)));
  const close = () => {
    if (current) segments.push(current);
    current = null;
    candidate = null;
  };

  for (const { time, frequency } of samples) {
    if (frequency === null || time - previous > STALL_MS) close();
    previous = time;
    if (frequency === null) continue;
    const pitch = frequencyToMidi(frequency) - offset;

    if (current && Math.abs(pitch - center(current)) <= WANDER) {
      current.pitches.push(pitch);
      current.end = time;
      candidate = null;
      continue;
    }
    if (candidate && Math.abs(pitch - center(candidate)) <= WANDER) {
      candidate.pitches.push(pitch);
      candidate.end = time;
    } else {
      candidate = { start: time, end: time, pitches: [pitch] };
    }
    if (candidate.end - candidate.start >= SETTLE_MS) {
      if (current) {
        current.end = candidate.start;
        segments.push(current);
      }
      current = candidate;
      candidate = null;
    }
  }
  close();

  const kept = segments.filter((s) => s.end - s.start >= MIN_NOTE_MS);
  if (kept.length === 0) throw new MelodyError("no sung notes were heard");
  const zero = kept[0]!.start;
  const notes = kept.map((s): MelodyNote => {
    const start = Math.round(s.start - zero);
    const end = Math.round(s.end - zero);
    return { start: start / 1000, duration: (end - start) / 1000, midi: Math.round(median(s.pitches)) };
  });
  return { format: MELODY_FORMAT, title, tempo: 60, notes };
}
