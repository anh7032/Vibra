export const SAMPLE_RATE = 44100;

export function sine(frequency: number, length = 2048, amplitude = 0.5, sampleRate = SAMPLE_RATE): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = amplitude * Math.sin((2 * Math.PI * frequency * i) / sampleRate);
  return out;
}

/** Band-limited sawtooth: rich in harmonics like a real voice, so it catches octave errors. */
export function sawtooth(frequency: number, length = 2048, harmonics = 12, sampleRate = SAMPLE_RATE): Float32Array {
  const out = new Float32Array(length);
  for (let h = 1; h <= harmonics; h++) {
    for (let i = 0; i < length; i++) {
      out[i] = out[i]! + (0.3 / h) * Math.sin((2 * Math.PI * frequency * h * i) / sampleRate);
    }
  }
  return out;
}

/** Deterministic white noise (LCG), so the test never flakes. */
export function noise(length = 2048, amplitude = 0.3, seed = 42): Float32Array {
  const out = new Float32Array(length);
  let s = seed;
  for (let i = 0; i < length; i++) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    out[i] = amplitude * ((s / 4294967296) * 2 - 1);
  }
  return out;
}
