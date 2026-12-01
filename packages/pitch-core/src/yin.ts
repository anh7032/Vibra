/**
 * YIN fundamental-frequency estimator (de Cheveigne and Kawahara, 2002).
 *
 * A pure function over one frame of mono samples, so the same code runs in the
 * browser, in React Native (Hermes) and in tests.
 */

export interface YinOptions {
  /** Absolute threshold on the normalised difference function. Lower is stricter. */
  threshold?: number;
  /** Lowest frequency to look for, in Hz. Bounds the work per frame. */
  minFrequency?: number;
  /** Highest frequency to look for, in Hz. */
  maxFrequency?: number;
  /** Frames quieter than this RMS level are treated as silence. */
  minRms?: number;
  /** Reject a pitch whose best dip is above this value (too noisy to trust). */
  maxAperiodicity?: number;
}

export interface PitchEstimate {
  /** Fundamental frequency in Hz. */
  frequency: number;
  /** 0..1, how periodic the frame is (1 = perfectly periodic). */
  clarity: number;
  /** Root-mean-square level of the frame, 0..1 for normalised audio. */
  rms: number;
}

const DEFAULTS: Required<YinOptions> = {
  threshold: 0.15,
  minFrequency: 70,
  maxFrequency: 1100,
  // Android's "unprocessed" mic input has no automatic gain, so singing a
  // forearm away from the phone can sit around 0.005-0.01 RMS.
  minRms: 0.004,
  maxAperiodicity: 0.35,
};

/** Reused between calls so a 60 fps loop does not allocate. */
let scratch = new Float32Array(0);

export function rms(frame: ArrayLike<number>): number {
  if (frame.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    const v = frame[i]!;
    sum += v * v;
  }
  return Math.sqrt(sum / frame.length);
}

/**
 * Estimate the fundamental frequency of `frame`.
 * Returns `null` for silence or for frames without a clear pitch.
 */
export function detectPitch(
  frame: ArrayLike<number>,
  sampleRate: number,
  options: YinOptions = {},
): PitchEstimate | null {
  const o = { ...DEFAULTS, ...options };
  const level = rms(frame);
  if (level < o.minRms) return null;

  const half = Math.floor(frame.length / 2);
  const tauMin = Math.max(2, Math.floor(sampleRate / o.maxFrequency));
  const tauMax = Math.min(half - 2, Math.ceil(sampleRate / o.minFrequency));
  if (tauMax <= tauMin + 1) return null;

  if (scratch.length < tauMax + 2) scratch = new Float32Array(tauMax + 2);
  const d = scratch;

  // Difference function d(tau), only for the lags we need.
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    let sum = 0;
    for (let j = 0; j < half; j++) {
      const delta = frame[j]! - frame[j + tau]!;
      sum += delta * delta;
    }
    d[tau] = sum;
  }

  // Cumulative mean normalised difference d'(tau).
  d[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= tauMax + 1; tau++) {
    running += d[tau]!;
    d[tau] = running === 0 ? 1 : (d[tau]! * tau) / running;
  }

  // First dip under the threshold, then slide down to its local minimum.
  let tau = -1;
  for (let t = tauMin; t <= tauMax; t++) {
    if (d[t]! < o.threshold) {
      while (t + 1 <= tauMax && d[t + 1]! < d[t]!) t++;
      tau = t;
      break;
    }
  }
  // No dip under the threshold: use the global minimum if it is good enough.
  if (tau === -1) {
    let best = tauMin;
    for (let t = tauMin + 1; t <= tauMax; t++) if (d[t]! < d[best]!) best = t;
    if (d[best]! > o.maxAperiodicity) return null;
    tau = best;
  }

  // Parabolic interpolation around the dip for sub-sample accuracy.
  const s0 = d[tau - 1]!;
  const s1 = d[tau]!;
  const s2 = d[tau + 1]!;
  const denom = s0 + s2 - 2 * s1;
  const refined = denom === 0 ? tau : tau + (s0 - s2) / (2 * denom);

  return {
    frequency: sampleRate / refined,
    clarity: Math.max(0, Math.min(1, 1 - s1)),
    rms: level,
  };
}
