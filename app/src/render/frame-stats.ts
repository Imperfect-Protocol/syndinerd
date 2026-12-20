/** Pure frame-timing statistics. */

/** Percentile (0..100) of a sample list using linear interpolation. */
export function percentile(samples: readonly number[], p: number): number {
  if (samples.length === 0) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const index = (sorted.length - 1) * (Math.min(100, Math.max(0, p)) / 100);
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  const frac = index - lo;
  return sorted[lo] + (sorted[hi] - sorted[lo]) * frac;
}
