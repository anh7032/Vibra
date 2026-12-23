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

/** Room rumble lives below this; a voice keeps its pitch through its overtones. */
const HIGHPASS_HZ = 180;
/** Rate for the coarse search. The cost of the search falls with its square. */
const COARSE_RATE = 12000;
/** A dip this close to the deepest one counts as equally good, so the shortest period wins. */
const DIP_TOLERANCE = 0.2;

/** Reused between calls so a 60 fps loop does not allocate. */
let filtered = new Float32Array(0);
let coarse = new Float32Array(0);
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

/** Second-order Butterworth high-pass, written into `filtered`. */
function removeRumble(frame: ArrayLike<number>, sampleRate: number): void {
  const n = frame.length;
  if (filtered.length < n) filtered = new Float32Array(n);
  const w = (2 * Math.PI * HIGHPASS_HZ) / sampleRate;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / Math.SQRT2;
  const a0 = 1 + alpha;
  const b0 = (1 + cos) / 2 / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  // Start as if the first sample had been there forever, to keep the start-up bump small.
  let x1 = n > 0 ? frame[0]! : 0;
  let x2 = x1;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < n; i++) {
    const x = frame[i]!;
    const y = b0 * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    filtered[i] = y;
  }
}

/**
 * Estimate the fundamental frequency of `frame`.
 * Returns `null` for silence or for frames without a clear pitch.
 *
 * The full YIN search runs on a downsampled copy, then only the lags around
 * the winner are measured again at the full rate. That gives the same accuracy
 * for about a tenth of the work, which a phone's JS engine needs to keep up.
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

  removeRumble(frame, sampleRate);
  const step = Math.max(1, Math.round(sampleRate / COARSE_RATE));

  // Use the end of the frame: the filter needs a few ms to settle at the start.
  const offset = Math.max(0, frame.length - half - tauMax - 3 * step);
  const m = Math.floor((frame.length - offset) / step);
  if (coarse.length < m) coarse = new Float32Array(m);
  let energy = 0;
  for (let i = 0; i < m; i++) {
    let sum = 0;
    for (let k = 0; k < step; k++) sum += filtered[offset + i * step + k]!;
    const v = sum / step;
    coarse[i] = v;
    energy += v * v;
  }
  // Loud rumble with nothing above it is silence too.
  if (Math.sqrt(energy / m) < o.minRms / 4) return null;

  const window = Math.floor(half / step);
  const lagMin = Math.max(2, Math.floor(tauMin / step));
  const lagMax = Math.min(m - window - 1, Math.ceil(tauMax / step));
  if (scratch.length < lagMax + 2) scratch = new Float32Array(lagMax + 2);
  const d = scratch;

  // Difference function and its cumulative mean normalised form d'(lag).
  d[0] = 1;
  let running = 0;
  for (let lag = 1; lag <= lagMax; lag++) {
    let sum = 0;
    for (let j = 0; j < window; j++) {
      const delta = coarse[j]! - coarse[j + lag]!;
      sum += delta * delta;
    }
    running += sum;
    d[lag] = running === 0 ? 1 : (sum * lag) / running;
  }

  // Depth of the dip at `lag`, read between samples: the coarse grid can
  // straddle a narrow dip and make it look shallower than its multiples.
  const depth = (lag: number): number => {
    const curve = d[lag - 1]! + d[lag + 1]! - 2 * d[lag]!;
    const slope = d[lag - 1]! - d[lag + 1]!;
    return curve <= 0 ? d[lag]! : Math.max(0, d[lag]! - (slope * slope) / (8 * curve));
  };
  const isDip = (lag: number): boolean => d[lag]! <= d[lag - 1]! && d[lag]! < d[lag + 1]!;

  // Every multiple of the period is a dip as well, and with noise any of them
  // can be the deepest. Take the first one that is about as good as the best.
  let best = Infinity;
  for (let lag = lagMin; lag < lagMax; lag++) if (isDip(lag)) best = Math.min(best, depth(lag));
  if (best > o.maxAperiodicity) return null;
  const limit = Math.max(o.threshold, best + DIP_TOLERANCE);
  let lag = lagMin;
  while (lag < lagMax && !(isDip(lag) && depth(lag) <= limit)) lag++;
  if (lag === lagMax) return null;
  const aperiodicity = depth(lag);

  // Measure again at the full rate, around the winning lag only.
  const difference = (tau: number): number => {
    let sum = 0;
    for (let j = offset; j < offset + half; j++) {
      const delta = filtered[j]! - filtered[j + tau]!;
      sum += delta * delta;
    }
    return sum;
  };
  const from = Math.max(1, (lag - 1) * step);
  const to = Math.min(frame.length - offset - half - 1, (lag + 1) * step);
  let tau = from;
  let s0 = Infinity;
  let s1 = Infinity;
  let s2 = Infinity;
  let previous = difference(from - 1);
  let current = difference(from);
  for (let t = from; t <= to; t++) {
    const next = difference(t + 1);
    if (current < s1) {
      tau = t;
      s0 = previous;
      s1 = current;
      s2 = next;
    }
    previous = current;
    current = next;
  }

  // Parabolic interpolation around the dip for sub-sample accuracy.
  const curve = s0 + s2 - 2 * s1;
  const refined = curve <= 0 ? tau : tau + Math.max(-1, Math.min(1, (s0 - s2) / (2 * curve)));
  const frequency = sampleRate / refined;
  if (frequency > o.maxFrequency) return null;

  return { frequency, clarity: Math.max(0, Math.min(1, 1 - aperiodicity)), rms: level };
}
