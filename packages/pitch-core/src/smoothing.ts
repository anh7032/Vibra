/**
 * Median of the last `size` pitch values. Removes single-frame octave jumps
 * without the lag of a moving average.
 *
 * A sung note often drops out for a frame or two (breath noise, consonants,
 * a quiet phone mic). Up to `holdFrames` missing frames in a row keep the
 * last pitch instead of breaking the line; after that the note is over.
 */
export class MedianSmoother {
  private readonly values: number[] = [];
  private misses = 0;
  private last: number | null = null;

  constructor(
    private readonly size = 5,
    private readonly holdFrames = 0,
  ) {}

  push(value: number | null): number | null {
    if (value === null) {
      this.misses++;
      if (this.last !== null && this.misses <= this.holdFrames) return this.last;
      this.reset();
      return null;
    }
    this.misses = 0;
    this.values.push(value);
    if (this.values.length > this.size) this.values.shift();
    const sorted = [...this.values].sort((a, b) => a - b);
    this.last = sorted[Math.floor(sorted.length / 2)]!;
    return this.last;
  }

  reset(): void {
    this.values.length = 0;
    this.last = null;
    this.misses = 0;
  }
}
