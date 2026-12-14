import { describe, expect, it } from "vitest";
import { describeCosts, fingerprint, labChecks, runLabel, sealed } from "./lab-report";

const base = {
  status: "complete",
  engineVersion: "1.0.0",
  execution: { fillAt: "nextOpen" as const, stopTrigger: "close" as const },
  costs: { commission: { perTrade: 1 }, slippageBps: 5 },
  range: { start: "2016-01-04", end: "2026-12-11" },
  outOfSampleStart: "2023-01-03",
};

describe("lab report", () => {
  it("labels runs like specimens", () => {
    expect(runLabel(42)).toBe("No. 0042");
    expect(runLabel(12345)).toBe("No. 12345");
    expect(fingerprint("a1b2c3d4e5f6")).toBe("a1b2c3d4");
    expect(fingerprint(undefined)).toBe("—");
  });

  it("describes costs in plain words", () => {
    expect(describeCosts(base.costs)).toBe("$1 a trade + 5 bps slippage");
    expect(describeCosts({ commission: {}, slippageBps: 0 })).toBeNull();
  });

  it("stamps the seal on a finished run with every check passed", () => {
    const checks = labChecks(base);
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(sealed(checks)).toBe(true);
  });

  it("never claims costs or a split the run didn't have", () => {
    const checks = labChecks({
      ...base,
      costs: { commission: {}, slippageBps: 0 },
      outOfSampleStart: null,
    });
    expect(checks.find((c) => c.key === "costs")!.ok).toBe(false);
    expect(checks.find((c) => c.key === "split")!.ok).toBe(false);
    // Costs and split are reported honestly, but the seal is about look-ahead and fills.
    expect(sealed(checks)).toBe(true);
  });

  it("does not seal a run that never finished", () => {
    expect(sealed(labChecks({ ...base, status: "failed" }))).toBe(false);
  });
});
