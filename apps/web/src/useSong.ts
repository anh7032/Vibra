import { useCallback, useEffect, useRef, useState } from "react";
import sample from "@vibra/pitch-core/songs/frere-jacques.json";
import { MelodyError, melodyTimeline, parseMelody, type Melody, type TimedNote } from "@vibra/pitch-core";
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

  /** Read a melody from the user's disk. It stays in this tab and is never uploaded. */
  const open = useCallback(async (file: File) => {
    try {
      if (file.size > MAX_FILE_BYTES) throw new MelodyError("file is larger than 2 MB");
      const next = parseMelody(JSON.parse(await file.text()));
      if (next.notes.some((n) => n.midi < LOW_MIDI || n.midi > HIGH_MIDI)) {
        throw new MelodyError(`notes must be from ${LOW_MIDI} (Mi2) to ${HIGH_MIDI} (Đô6) to fit the chart`);
      }
      stop();
      setMelody(next);
      setError(null);
    } catch (err) {
      if (err instanceof MelodyError) setError(err.message);
      else if (err instanceof SyntaxError) setError("file không phải JSON hợp lệ");
      else setError(err instanceof Error ? err.message : String(err));
    }
  }, [stop]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return { melody, playing, error, running, play, stop, open };
}
