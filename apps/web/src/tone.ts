/**
 * Harmonic levels (fundamental first). A bare sine below ~250 Hz is close to
 * silent on laptop speakers; overtones like a plucked string's make every note
 * audible while the pitch stays the fundamental.
 */
const HARMONICS = [1, 0.6, 0.4, 0.25, 0.15, 0.1];

export const TONE_VOLUME = 0.2;

export function createTone(context: AudioContext): OscillatorNode {
  const oscillator = context.createOscillator();
  const imag = new Float32Array([0, ...HARMONICS]);
  oscillator.setPeriodicWave(context.createPeriodicWave(new Float32Array(imag.length), imag));
  return oscillator;
}
