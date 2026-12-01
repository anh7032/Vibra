/**
 * Median of the last `size` pitch values. Removes single-frame octave jumps
 * without the lag of a moving average.
 */
export class MedianSmoother {
  private readonly values: number[] = [];

  constructor(private readonly size = 5) {}

  push(value: number | null): number | null {
    if (value === null) {
      this.values.length = 0;
      return null;
    }
    this.values.push(value);
    if (this.values.length > this.size) this.values.shift();
    const sorted = [...this.values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)]!;
  }

  reset(): void {
    this.values.length = 0;
  }
}
