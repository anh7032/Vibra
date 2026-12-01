import { describe, expect, it } from "vitest";
import { detectPitch } from "../src/yin";
import { centsBetween } from "../src/notes";
import { SAMPLE_RATE, noise, sawtooth, sine } from "./signals";

describe("detectPitch", () => {
  it.each([82.41, 110, 196, 261.63, 440, 659.25, 987.77])("finds a %f Hz sine within 5 cents", (f) => {
    const result = detectPitch(sine(f), SAMPLE_RATE);
    expect(result).not.toBeNull();
    expect(Math.abs(centsBetween(result!.frequency, f))).toBeLessThan(5);
    expect(result!.clarity).toBeGreaterThan(0.9);
  });

  it.each([110, 220, 330])("finds the fundamental of a harmonic-rich %f Hz tone, not an octave", (f) => {
    const result = detectPitch(sawtooth(f), SAMPLE_RATE);
    expect(result).not.toBeNull();
    expect(Math.abs(centsBetween(result!.frequency, f))).toBeLessThan(10);
  });

  it("works at 48 kHz, the usual Android rate", () => {
    const result = detectPitch(sine(440, 2048, 0.5, 48000), 48000);
    expect(result).not.toBeNull();
    expect(Math.abs(centsBetween(result!.frequency, 440))).toBeLessThan(5);
  });

  it("returns null for silence", () => {
    expect(detectPitch(new Float32Array(2048), SAMPLE_RATE)).toBeNull();
    expect(detectPitch(sine(440, 2048, 0.001), SAMPLE_RATE)).toBeNull();
  });

  it("returns null for white noise", () => {
    expect(detectPitch(noise(), SAMPLE_RATE)).toBeNull();
  });

  it("never reports a pitch above the configured maximum", () => {
    const result = detectPitch(sine(1500), SAMPLE_RATE, { maxFrequency: 1100 });
    if (result) expect(result.frequency).toBeLessThan(1100);
  });
});
