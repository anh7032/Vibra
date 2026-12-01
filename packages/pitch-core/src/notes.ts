/** Note naming and cent offsets, with A4 = 440 Hz by default. */

const LETTERS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;
const SOLFEGE = ["Đô", "Đô#", "Rê", "Rê#", "Mi", "Fa", "Fa#", "Son", "Son#", "La", "La#", "Si"] as const;

export interface NoteInfo {
  /** Nearest MIDI note number (60 = C4). */
  midi: number;
  /** Letter name with sharp, e.g. "A#". */
  letter: string;
  /** Vietnamese solfège name, e.g. "La#". */
  solfege: string;
  /** Scientific-pitch octave, e.g. 4 for A4. */
  octave: number;
  /** Distance from the nearest note, in cents (-50..+50). */
  cents: number;
}

export function frequencyToMidi(frequency: number, a4 = 440): number {
  return 69 + 12 * Math.log2(frequency / a4);
}

export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * 2 ** ((midi - 69) / 12);
}

/** Signed distance between two frequencies in cents (positive = `frequency` is higher). */
export function centsBetween(frequency: number, reference: number): number {
  return 1200 * Math.log2(frequency / reference);
}

export function noteInfo(frequency: number, a4 = 440): NoteInfo {
  const exact = frequencyToMidi(frequency, a4);
  const midi = Math.round(exact);
  const index = ((midi % 12) + 12) % 12;
  return {
    midi,
    letter: LETTERS[index]!,
    solfege: SOLFEGE[index]!,
    octave: Math.floor(midi / 12) - 1,
    cents: (exact - midi) * 100,
  };
}
