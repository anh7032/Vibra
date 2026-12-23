import { useCallback, useEffect, useRef, useState } from "react";
import sample from "@vibra/pitch-core/songs/frere-jacques.json";
import {
  MelodyError,
  fitRange,
  melodyTimeline,
  parseMelody,
  readMidi,
  type Melody,
  type MidiPart,
  type TimedNote,
} from "@vibra/pitch-core";
import { HIGH_MIDI, LOW_MIDI } from "./PitchTrace";

/** Time to get ready between pressing play and the first note. */
const LEAD_IN_MS = 3000;
const MAX_FILE_BYTES = 2_000_000;

/** What the chart needs to draw the song; null when no song is running. */
export interface RunningSong {
  notes: TimedNote[];
  /** performance.now() at which the song's first beat falls. */
  startedAt: number;
}

export function useSong() {
  const [melody, setMelody] = useState<Melody>(() => parseMelody(sample));
  /** The parts of an opened MIDI file, best guess first; empty for other songs. */
  const [parts, setParts] = useState<MidiPart[]>([]);
  const [part, setPart] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<RunningSong | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    running.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(() => {
    window.clearTimeout(timer.current);
    const notes = melodyTimeline(melody);
    running.current = { notes, startedAt: performance.now() + LEAD_IN_MS };
    timer.current = window.setTimeout(stop, LEAD_IN_MS + notes.at(-1)!.endMs + 1000);
    setPlaying(true);
  }, [melody, stop]);

  const load = useCallback((next: Melody) => {
    const fitted = fitRange(next, LOW_MIDI, HIGH_MIDI);
    if (!fitted) throw new MelodyError("the notes span too many octaves to fit the chart");
    stop();
    setMelody(fitted);
  }, [stop]);

  const report = useCallback((err: unknown) => {
    if (err instanceof SyntaxError) setError("file không phải JSON hợp lệ");
    else setError(err instanceof Error ? err.message : String(err));
  }, []);

  /** Read a melody or MIDI file from the user's disk. It stays in this tab and is never uploaded. */
  const open = useCallback(async (file: File) => {
    try {
      if (file.size > MAX_FILE_BYTES) throw new MelodyError("file is larger than 2 MB");
      if (/\.midi?$/i.test(file.name)) {
        const found = readMidi(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.midi?$/i, "") || "MIDI");
        load(found[0]!.melody);
        setParts(found);
      } else {
        load(parseMelody(JSON.parse(await file.text())));
        setParts([]);
      }
      setPart(0);
      setError(null);
    } catch (err) {
      report(err);
    }
  }, [load, report]);

  /** Sing another part of the same MIDI file. */
  const choosePart = useCallback((index: number) => {
    try {
      load(parts[index]!.melody);
      setPart(index);
      setError(null);
    } catch (err) {
      report(err);
    }
  }, [load, parts, report]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { melody, parts, part, playing, error, running, play, stop, open, choosePart };
}
