import { describe, expect, it } from "vitest";
import { downsample, sparkPaths } from "./result-card";

describe("result card chart", () => {
  it("keeps the first and last point when thinning", () => {
    const pts = Array.from({ length: 1000 }, (_, i) => i);
    const out = downsample(pts, 50);
    expect(out).toHaveLength(50);
    expect(out[0]).toBe(0);
    expect(out[49]).toBe(999);
  });

  it("puts strategy and benchmark on one scale and marks the test period", () => {
    const pts = [
      { date: "2020-01-02", equity: 100, benchmark: 50 },
      { date: "2021-01-04", equity: 150, benchmark: 55 },
      { date: "2022-01-03", equity: 200, benchmark: 60 },
    ];
    const s = sparkPaths(pts, 300, 100, "2021-06-01")!;
    // Strategy doubles (the top of the chart), benchmark grows 20%.
    expect(s.strategy.startsWith("M0.0 96.0")).toBe(true);
    expect(s.strategy.endsWith("L300.0 4.0")).toBe(true);
    expect(s.splitX).toBe(300);
    expect(sparkPaths(pts.slice(0, 1), 300, 100)).toBeNull();
  });
});
