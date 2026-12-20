import { describe, expect, it } from "vitest";
import { percentile } from "@/render/frame-stats";

describe("frame percentiles", () => {
  it("returns the requested linearly-interpolated percentiles", () => {
    const samples = Array.from({ length: 101 }, (_, i) => i);
    expect(percentile(samples, 0)).toBe(0);
    expect(percentile(samples, 5)).toBeCloseTo(5);
    expect(percentile(samples, 25)).toBeCloseTo(25);
    expect(percentile(samples, 50)).toBeCloseTo(50);
    expect(percentile(samples, 75)).toBeCloseTo(75);
    expect(percentile(samples, 95)).toBeCloseTo(95);
    expect(percentile(samples, 100)).toBe(100);
  });

  it("sorts the samples and handles small/empty lists", () => {
    expect(percentile([30, 10, 20], 50)).toBe(20);
    expect(percentile([], 50)).toBe(0);
  });
});
