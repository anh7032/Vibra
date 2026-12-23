/**
 * Read the sung melody out of a Standard MIDI File.
 *
 * A MIDI file holds the whole arrangement, so every part is turned into a
 * one-voice melody and the most vocal-looking one comes first.
 */
import { MELODY_FORMAT, MelodyError, type Melody, type MelodyNote } from "./melody";

export interface MidiPart {
  name: string;
  melody: Melody;
}

interface RawNote {
  start: number;
  end: number;
  midi: number;
}

interface RawPart {
  track: number;
  channel: number;
  notes: RawNote[];
}

const DRUM_CHANNEL = 9;
const DEFAULT_US_PER_BEAT = 500_000;
/** Shorter leftovers, after overlaps are cut, are not something anyone sings. */
const MIN_NOTE_MS = 30;
const VOCAL_NAME = /vocal|voice|melod|sing|lead|lyric|karaoke|giọng|lời|hát/i;

/** Bounds-checked big-endian reader: a cut-off file gives a clear error. */
class Reader {
  constructor(
    private readonly bytes: Uint8Array,
    public at = 0,
    public readonly end = bytes.length,
  ) {}

  byte(): number {
    if (this.at >= this.end) throw new MelodyError("MIDI file is cut off");
    return this.bytes[this.at++]!;
  }

  uint(size: number): number {
    let v = 0;
    for (let i = 0; i < size; i++) v = v * 256 + this.byte();
    return v;
  }

  /** Variable-length number, at most four bytes. */
  varint(): number {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = this.byte();
      v = v * 128 + (b & 0x7f);
      if (b < 0x80) return v;
    }
    throw new MelodyError("MIDI file has a broken length");
  }

  take(size: number): Uint8Array {
    if (this.at + size > this.end) throw new MelodyError("MIDI file is cut off");
    this.at += size;
    return this.bytes.subarray(this.at - size, this.at);
  }
}

function latin1(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => String.fromCharCode(b)).join("");
}

/** MIDI does not say how text is encoded: use UTF-8 when it is valid, else Latin-1. */
function decode(bytes: Uint8Array): string {
  try {
    return decodeURIComponent(Array.from(bytes, (b) => "%" + b.toString(16).padStart(2, "0")).join(""));
  } catch {
    return latin1(bytes);
  }
}

/** Keep one voice: the higher note wins, and a note ends when the next one starts. */
function oneVoice(notes: RawNote[]): RawNote[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start || b.midi - a.midi);
  const out: RawNote[] = [];
  for (const n of sorted) {
    const last = out.at(-1);
    if (last && n.start < last.end) {
      if (n.start === last.start || n.midi < last.midi) continue;
      last.end = n.start;
    }
    out.push({ ...n });
  }
  return out;
}

/** Every pitched part of the file as a melody, best guess for the singer first. Throws `MelodyError`. */
export function readMidi(bytes: Uint8Array, title: string): MidiPart[] {
  const file = new Reader(bytes);
  if (bytes.length < 14 || latin1(file.take(4)) !== "MThd") throw new MelodyError("not a MIDI file");
  const headerSize = file.uint(4);
  const header = new Reader(file.take(headerSize));
  if (header.uint(2) > 1) throw new MelodyError("MIDI format 2 is not supported");
  header.uint(2); // track count: the chunks themselves are the truth
  const division = header.uint(2);
  if (division === 0 || division >= 0x8000) throw new MelodyError("MIDI files timed in video frames are not supported");

  const parts = new Map<string, RawPart>();
  const names = new Map<number, string>();
  const tempos: { tick: number; us: number }[] = [];
  const lyrics: { tick: number; text: string }[] = [];

  for (let track = 0; file.at + 8 <= file.end; ) {
    const type = latin1(file.take(4));
    const chunk = new Reader(file.take(file.uint(4)));
    if (type !== "MTrk") continue;
    let tick = 0;
    let status = 0;
    const held = new Map<number, RawNote>();

    while (chunk.at < chunk.end) {
      tick += chunk.varint();
      let first = chunk.byte();
      if (first === 0xff) {
        const kind = chunk.byte();
        const data = chunk.take(chunk.varint());
        if (kind === 0x2f) break;
        if (kind === 0x03 && !names.has(track)) names.set(track, decode(data).trim());
        if (kind === 0x05) lyrics.push({ tick, text: decode(data) });
        if (kind === 0x51 && data.length === 3) {
          const us = data[0]! * 65536 + data[1]! * 256 + data[2]!;
          if (us > 0) tempos.push({ tick, us });
        }
        continue;
      }
      if (first === 0xf0 || first === 0xf7) {
        chunk.take(chunk.varint());
        continue;
      }
      if (first >= 0x80) {
        status = first;
        first = chunk.byte();
      }
      const kind = status & 0xf0;
      if (kind < 0x80 || kind === 0xf0) throw new MelodyError("MIDI file has an unknown event");
      const second = kind === 0xc0 || kind === 0xd0 ? 0 : chunk.byte();
      if (kind !== 0x80 && kind !== 0x90) continue;

      const channel = status & 0x0f;
      const id = channel * 128 + (first & 0x7f);
      const open = held.get(id);
      if (open) {
        open.end = tick;
        held.delete(id);
      }
      if (kind === 0x90 && second > 0 && channel !== DRUM_CHANNEL) {
        const note = { start: tick, end: tick, midi: first & 0x7f };
        held.set(id, note);
        const key = `${track}:${channel}`;
        if (!parts.has(key)) parts.set(key, { track, channel, notes: [] });
        parts.get(key)!.notes.push(note);
      }
    }
    for (const note of held.values()) note.end = tick;
    track++;
  }

  // Songs may change tempo; the melody format has one, so go through real time.
  tempos.sort((a, b) => a.tick - b.tick);
  const map = [{ tick: 0, ms: 0, us: DEFAULT_US_PER_BEAT }];
  for (const t of tempos) {
    const last = map.at(-1)!;
    const ms = last.ms + ((t.tick - last.tick) * last.us) / division / 1000;
    if (t.tick === last.tick) last.us = t.us;
    else map.push({ tick: t.tick, ms, us: t.us });
  }
  const toMs = (tick: number): number => {
    let low = 0;
    let high = map.length - 1;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (map[mid]!.tick <= tick) low = mid;
      else high = mid - 1;
    }
    const at = map[low]!;
    return at.ms + ((tick - at.tick) * at.us) / division / 1000;
  };
  const tempo = Math.min(400, Math.max(20, Math.round(60_000_000 / map[0]!.us)));
  const beat = 60_000 / tempo;

  const syllables = new Map<number, string>();
  for (const l of lyrics) {
    const text = l.text.replace(/[\r\n/\\]/g, " ").trim();
    if (text) syllables.set(l.tick, text);
  }

  const found = [...parts.values()].flatMap((part) => {
    const voice = oneVoice(part.notes).filter((n) => toMs(n.end) - toMs(n.start) >= MIN_NOTE_MS);
    if (voice.length === 0) return [];
    // Without backing music a long intro is only waiting, so start at the first note.
    const offset = toMs(voice[0]!.start);
    let withLyric = 0;
    const notes = voice.map((n): MelodyNote => {
      const lyric = syllables.get(n.start);
      if (lyric) withLyric++;
      const start = (toMs(n.start) - offset) / beat;
      return { start, duration: (toMs(n.end) - offset) / beat - start, midi: n.midi, ...(lyric ? { lyric } : {}) };
    });
    const name = names.get(part.track) ?? "";
    const mean = voice.reduce((sum, n) => sum + n.midi, 0) / voice.length;
    const score =
      (VOCAL_NAME.test(name) ? 4 : 0) +
      (4 * withLyric) / voice.length +
      voice.length / part.notes.length + // chords lose notes, a singer does not
      (mean >= 50 && mean <= 80 ? 1 : 0) +
      Math.min(1, voice.length / 50);
    return [{ score, name: name || `Track ${part.track + 1}`, channel: part.channel, notes }];
  });
  if (found.length === 0) throw new MelodyError("MIDI file has no notes to sing");

  return found
    .sort((a, b) => b.score - a.score)
    .map(({ name, channel, notes }) => ({
      name: found.filter((f) => f.name === name).length > 1 ? `${name} (${channel + 1})` : name,
      melody: { format: MELODY_FORMAT, title, tempo, notes },
    }));
}
