import { useCallback, useEffect, useRef, useState } from "react";
import sample from "@vibra/pitch-core/songs/frere-jacques.json";
import {
  MelodyError,
  fitRange,
  melodyTimeline,
  parseMelody,
  readMidi,
  transcribe,
  type Melody,
  type MidiPart,
  type SungSample,
  type TimedNote,
} from "@vibra/pitch-core";
import { playGuide } from "./guide";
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
  /** True for a melody made by singing, until another song is opened: it exists only in this tab. */
  const [recorded, setRecorded] = useState(false);
  const [sound, setSound] = useState(true);
  const soundRef = useRef(true);
  const audio = useRef<{ context: AudioContext; volume: GainNode } | null>(null);
  /** Counts play and stop, so a slow start notices that it was cancelled. */
  const run = useRef(0);
  const running = useRef<RunningSong | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const stop = useCallback(() => {
    run.current++;
    window.clearTimeout(timer.current);
    void audio.current?.context.close();
    audio.current = null;
    running.current = null;
    setPlaying(false);
  }, []);

  const play = useCallback(async () => {
    stop();
    const mine = run.current;
    setPlaying(true);
    const notes = melodyTimeline(melody);
    const context = new AudioContext();
    audio.current = { context, volume: context.createGain() };
    // The clock stands still until the context really runs. If the browser never
    // lets it, carry on silently: the bars are still worth following.
    await Promise.race([context.resume().catch(() => {}), new Promise((r) => setTimeout(r, 1000))]);
    if (run.current !== mine) return;
    if (context.state === "running") {
      const latency = context.baseLatency + (context.outputLatency || 0);
      const volume = playGuide(context, notes, context.currentTime + LEAD_IN_MS / 1000 - latency);
      volume.gain.value = soundRef.current ? 1 : 0;
      audio.current = { context, volume };
    }
    running.current = { notes, startedAt: performance.now() + LEAD_IN_MS };
    timer.current = window.setTimeout(stop, LEAD_IN_MS + notes.at(-1)!.endMs + 1000);
  }, [melody, stop]);

  const toggleSound = useCallback((on: boolean) => {
    soundRef.current = on;
    setSound(on);
    if (audio.current) audio.current.volume.gain.value = on ? 1 : 0;
  }, []);

  const load = useCallback((next: Melody, isRecorded = false) => {
    const fitted = fitRange(next, LOW_MIDI, HIGH_MIDI);
    if (!fitted) throw new MelodyError("the notes span too many octaves to fit the chart");
    stop();
    setMelody(fitted);
    setRecorded(isRecorded);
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

  /** Use what was just sung as the song. */
  const fromSinging = useCallback((samples: SungSample[], title: string) => {
    try {
      load(transcribe(samples, title), true);
      setParts([]);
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

  useEffect(() => stop, [stop]);

  return {
    melody, parts, part, recorded, playing, sound, error, running,
    play, stop, open, choosePart, toggleSound, fromSinging,
  };
}
