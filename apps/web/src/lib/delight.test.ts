import { describe, expect, it } from "vitest";
import { formatFigure, goalProgress, marketBeat, parseFigure, potMilestone } from "./delight";

describe("rolling figures", () => {
  it("keeps money, percent and words around the number", () => {
    const f = parseFigure("$12,345")!;
    expect(f).toMatchObject({ prefix: "$", value: 12345, grouped: true, decimals: 0 });
    expect(formatFigure(f, 1234.4)).toBe("$1,234");
    const p = parseFigure("+3.25% a year")!;
    expect(formatFigure(p, 1)).toBe("+1.00% a year");
    expect(formatFigure(parseFigure("−$1,200.50")!, 0)).toBe("−$0.00");
    expect(formatFigure(parseFigure("-12.3%")!, 6.04)).toBe("-6.0%");
  });

  it("leaves alone things that are not figures", () => {
    expect(parseFigure("—")).toBeNull();
    expect(parseFigure("Dec 4, 2025")).toBeNull();
    expect(parseFigure("Version 3")).toBeNull();
    expect(parseFigure("2031")).toBeNull();
    expect(parseFigure("$2,031")).not.toBeNull();
    expect(parseFigure("1999%")).not.toBeNull();
  });
});

describe("beating the market", () => {
  it("counts only a positive test period ahead of the benchmark, with trades", () => {
    expect(marketBeat({ totalReturn: 0.2, tradeCount: 4 }, { totalReturn: 0.12 })).toMatchObject({
      margin: expect.closeTo(0.08),
    });
    expect(marketBeat({ totalReturn: 0.1, tradeCount: 4 }, { totalReturn: 0.12 })).toBeNull();
    expect(marketBeat({ totalReturn: -0.01, tradeCount: 4 }, { totalReturn: -0.2 })).toBeNull();
    expect(marketBeat({ totalReturn: 0.2, tradeCount: 0 }, { totalReturn: 0.1 })).toBeNull();
    expect(marketBeat(null, { totalReturn: 0.1 })).toBeNull();
  });
});

describe("milestones", () => {
  it("picks the best pot milestone", () => {
    expect(potMilestone({ totalReturn: 0.27, benchmarkReturn: 0.3, days: 10 })?.label).toBe(
      "Up 25%",
    );
    expect(potMilestone({ totalReturn: 1.1, benchmarkReturn: 0, days: 10 })?.label).toBe("Doubled");
    expect(potMilestone({ totalReturn: 0.05, benchmarkReturn: 0.02, days: 70 })?.id).toBe(
      "ahead-3m",
    );
    expect(potMilestone({ totalReturn: 0.05, benchmarkReturn: 0.02, days: 20 })).toBeNull();
    expect(potMilestone({ totalReturn: -0.05, benchmarkReturn: -0.1, days: 90 })).toBeNull();
  });

  it("marks quarter steps toward a goal", () => {
    const g = { start: 40_000, target: 80_000 };
    expect(goalProgress(30_000, g)).toEqual({ share: 0, milestone: null });
    expect(goalProgress(45_000, g).milestone).toBeNull();
    expect(goalProgress(50_000, g).milestone?.id).toBe("goal-25");
    expect(goalProgress(71_000, g).milestone?.id).toBe("goal-75");
    expect(goalProgress(95_000, g)).toMatchObject({ share: 1, milestone: { id: "goal-100" } });
  });
});
