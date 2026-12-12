/**
 * Round-trip latency measurement: play short clicks at known times, record
 * them back through the microphone, and compare.
 *
 * Everything here works on plain sample arrays so it can be unit-tested with
 * synthetic signals and shared by the web and Android measuring screens.
 */

export interface OnsetOptions {
  /** Envelope hop, in ms. The onset is placed at the first sample of the hop that crosses. */
  hopMs?: number;
  /** Ignore new onsets for this long after one is found (the click's room echo). */
  refractoryMs?: number;
  /** An onset must be this many times louder than the background level. */
  ratio?: number;
  /** ...and at least this loud in absolute terms (full scale = 1). */
  minLevel?: number;
}

const ONSET_DEFAULTS: Required<OnsetOptions> = {
  hopMs: 0.5,
  refractoryMs: 250,
  ratio: 8,
  minLevel: 0.02,
};

/**
 * Sample indices where a sharp sound starts. Background level is the median
 * of the per-hop peaks, so steady noise (a fan, traffic) raises the bar
 * instead of triggering it.
 */
export function detectOnsets(samples: ArrayLike<number>, sampleRate: number, options: OnsetOptions = {}): number[] {
  const o = { ...ONSET_DEFAULTS, ...options };
  const hop = Math.max(1, Math.round((o.hopMs / 1000) * sampleRate));
  const hops = Math.floor(samples.length / hop);
  if (hops === 0) return [];

  const peaks = new Float32Array(hops);
  for (let h = 0; h < hops; h++) {
    let peak = 0;
    for (let i = h * hop; i < (h + 1) * hop; i++) {
      const v = Math.abs(samples[i]!);
      if (v > peak) peak = v;
    }
    peaks[h] = peak;
  }

  const sorted = Float32Array.from(peaks).sort();
  const background = sorted[Math.floor(sorted.length / 2)]!;
  const threshold = Math.max(o.minLevel, background * o.ratio);
  const refractory = Math.round((o.refractoryMs / 1000) * sampleRate);

  const onsets: number[] = [];
  let blockedUntil = -1;
  for (let h = 0; h < hops; h++) {
    const start = h * hop;
    if (start < blockedUntil || peaks[h]! < threshold) continue;
    // Refine to the first sample inside this hop that crosses the threshold.
    let at = start;
    while (at < start + hop && Math.abs(samples[at]!) < threshold) at++;
    onsets.push(at);
    blockedUntil = at + refractory;
  }
  return onsets;
}

/**
 * Pair each emitted click with the first detected onset after it, within
 * `maxLatency` seconds. Returns one delay (seconds) per emitted click, or
 * `null` when that click was not heard.
 */
export function matchLatencies(emitted: number[], detected: number[], maxLatency = 0.5): (number | null)[] {
  const sortedDetected = [...detected].sort((a, b) => a - b);
  return emitted.map((t) => {
    const hit = sortedDetected.find((d) => d >= t && d - t <= maxLatency);
    return hit === undefined ? null : hit - t;
  });
}

export interface LatencySummary {
  /** Clicks that were heard. */
  count: number;
  /** Clicks that were played but not heard. */
  missed: number;
  medianMs: number;
  minMs: number;
  maxMs: number;
  /** Interquartile range: how much the delay wobbles between clicks. */
  spreadMs: number;
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
}

export function summarizeLatencies(delays: (number | null)[]): LatencySummary | null {
  const heard = delays.filter((d): d is number => d !== null).map((d) => d * 1000);
  if (heard.length === 0) return null;
  const sorted = heard.sort((a, b) => a - b);
  return {
    count: sorted.length,
    missed: delays.length - sorted.length,
    medianMs: quantile(sorted, 0.5),
    minMs: sorted[0]!,
    maxMs: sorted[sorted.length - 1]!,
    spreadMs: quantile(sorted, 0.75) - quantile(sorted, 0.25),
  };
}

/** A 3 ms click: a short burst of decaying noise is easy to hear and to detect. */
export function makeClick(sampleRate: number, durationMs = 3, seed = 7): Float32Array {
  const n = Math.max(1, Math.round((durationMs / 1000) * sampleRate));
  const out = new Float32Array(n);
  let s = seed;
  for (let i = 0; i < n; i++) {
    s = (s * 1664525 + 1013904223) % 4294967296;
    const noise = (s / 4294967296) * 2 - 1;
    out[i] = 0.9 * noise * (1 - i / n);
  }
  return out;
}
