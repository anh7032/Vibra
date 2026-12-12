import { describe, expect, it } from "vitest";
import { detectOnsets, makeClick, matchLatencies, summarizeLatencies } from "../src/latency";
import { noise } from "./signals";

const SR = 48000;

/** A recording with `click` copied in at each time (seconds), scaled, over optional noise. */
function recording(seconds: number, clickTimes: number[], gain = 0.5, background: Float32Array | null = null): Float32Array {
  const out = new Float32Array(Math.round(seconds * SR));
  if (background) for (let i = 0; i < out.length; i++) out[i] = background[i % background.length]!;
  const click = makeClick(SR);
  for (const t of clickTimes) {
    const at = Math.round(t * SR);
    for (let i = 0; i < click.length && at + i < out.length; i++) out[at + i] = out[at + i]! + gain * click[i]!;
  }
  return out;
}

describe("detectOnsets", () => {
  it("finds every click to within half a millisecond", () => {
    const times = [0.2, 0.8, 1.4, 2.0];
    const onsets = detectOnsets(recording(2.5, times), SR).map((i) => i / SR);
    expect(onsets).toHaveLength(4);
    onsets.forEach((t, k) => expect(Math.abs(t - times[k]!)).toBeLessThan(0.0005));
  });

  it("finds quiet clicks over steady background noise", () => {
    const times = [0.3, 0.9];
    const onsets = detectOnsets(recording(1.2, times, 0.15, noise(4096, 0.005)), SR);
    expect(onsets).toHaveLength(2);
  });

  it("finds very quiet clicks, as an unprocessed phone mic hears them", () => {
    expect(detectOnsets(recording(2, [0.4, 1.4], 0.01), SR)).toHaveLength(2);
  });

  it("still finds the clicks when the phone gets bumped in between", () => {
    const signal = recording(3, [0.5, 1.5, 2.5], 0.05);
    // A loud 60 Hz knock, ten times louder than the clicks.
    for (let i = 0; i < 0.05 * SR; i++) signal[Math.round(1 * SR) + i]! += 0.6 * Math.sin((2 * Math.PI * 60 * i) / SR);
    const onsets = detectOnsets(signal, SR).map((i) => i / SR);
    for (const t of [0.5, 1.5, 2.5]) expect(onsets.some((o) => Math.abs(o - t) < 0.001)).toBe(true);
  });

  it("reports nothing for steady noise alone", () => {
    expect(detectOnsets(recording(1, [], 0, noise(4096, 0.05)), SR)).toEqual([]);
  });

  it("ignores the echo right after a click", () => {
    // A click and a half-strength echo 40 ms later count once.
    const signal = recording(1, [0.3]);
    const echo = recording(1, [0.34], 0.25);
    for (let i = 0; i < signal.length; i++) signal[i] = signal[i]! + echo[i]!;
    expect(detectOnsets(signal, SR)).toHaveLength(1);
  });
});

describe("matchLatencies", () => {
  it("pairs each played click with the next heard one", () => {
    expect(matchLatencies([1, 2, 3], [1.12, 2.13, 3.11])).toEqual([
      expect.closeTo(0.12, 6),
      expect.closeTo(0.13, 6),
      expect.closeTo(0.11, 6),
    ]);
  });

  it("marks a click that was never heard", () => {
    expect(matchLatencies([1, 2], [1.1])).toEqual([expect.closeTo(0.1, 6), null]);
  });

  it("does not pair with a sound heard before the click or too late after it", () => {
    expect(matchLatencies([1], [0.9, 1.8], 0.5)).toEqual([null]);
  });

  it("recovers a known delay end to end", () => {
    const played = [0.5, 1.1, 1.7, 2.3];
    const delay = 0.137;
    const heard = detectOnsets(recording(3, played.map((t) => t + delay)), SR).map((i) => i / SR);
    const summary = summarizeLatencies(matchLatencies(played, heard))!;
    expect(summary.count).toBe(4);
    expect(summary.medianMs).toBeCloseTo(137, 0);
  });
});

describe("summarizeLatencies", () => {
  it("gives median, range and spread in milliseconds", () => {
    const s = summarizeLatencies([0.1, 0.12, 0.11, null, 0.13])!;
    expect(s).toMatchObject({ count: 4, missed: 1 });
    expect(s.medianMs).toBeCloseTo(115, 6);
    expect(s.minMs).toBeCloseTo(100, 6);
    expect(s.maxMs).toBeCloseTo(130, 6);
    expect(s.spreadMs).toBeCloseTo(15, 6);
  });

  it("returns null when nothing was heard", () => {
    expect(summarizeLatencies([null, null])).toBeNull();
  });
});
