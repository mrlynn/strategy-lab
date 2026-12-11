import type { EquityPoint, Idea, RunMetrics } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import {
  holdUpCheck,
  luckyYearCheck,
  nudgeCheck,
  nudgeIdea,
  otherTickersCheck,
  overfitReport,
  tradesCheck,
  yearlyReturns,
  type RunSummary,
} from "./overfit";

function m(over: Partial<RunMetrics> = {}): RunMetrics {
  return {
    startDate: "2016-01-04",
    endDate: "2025-12-31",
    tradingDays: 2500,
    startEquity: 100_000,
    endEquity: 200_000,
    totalReturn: 1,
    cagr: 0.07,
    maxDrawdown: -0.2,
    longestDrawdownDays: 200,
    sharpe: 0.8,
    sortino: 1,
    winRate: 0.55,
    profitFactor: 1.5,
    avgWin: 0.05,
    avgLoss: -0.03,
    exposure: 0.6,
    tradeCount: 40,
    ...over,
  };
}

function run(
  over: { full?: Partial<RunMetrics>; is?: Partial<RunMetrics>; oos?: Partial<RunMetrics> } = {},
): RunSummary {
  return {
    full: m(over.full),
    inSample: m({ sharpe: 0.8, ...over.is }),
    outOfSample: m({ sharpe: 0.75, ...over.oos }),
    benchmarkFull: m({ cagr: 0.1, tradeCount: 0 }),
  };
}

const idea: Idea = {
  name: "Golden cross",
  symbols: ["SPY"],
  buyWhen: [{ kind: "averageCrossesAbove", fastDays: 50, slowDays: 200 }],
  sellWhen: [{ kind: "rsiAbove", level: 70 }],
  stopLossPercent: 10,
  trailingStopPercent: null,
  takeProfitPercent: null,
  maxDaysHeld: null,
  summary: "",
  assumptions: [],
  cannotTest: null,
};

describe("nudgeIdea", () => {
  it("moves each number a little, one at a time", () => {
    const n = nudgeIdea(idea);
    const labels = n.map((x) => x.label);
    expect(labels).toContain("Buy fast average 50 days → 40 days");
    expect(labels).toContain("Buy slow average 200 days → 240 days");
    expect(labels).toContain("Sell RSI level 70 → 75");
    expect(labels).toContain("Stop loss 10% → 8%");
    expect(labels).toContain("Stop loss 10% → 12%");
    // The original isn't in the list, and each variant changes exactly one number.
    for (const v of n) expect(v.idea).not.toEqual(idea);
    expect(n.find((x) => x.label.startsWith("Buy fast"))!.idea.sellWhen).toEqual(idea.sellWhen);
  });

  it("never makes the fast average slower than the slow one", () => {
    const close: Idea = {
      ...idea,
      buyWhen: [{ kind: "averageCrossesAbove", fastDays: 45, slowDays: 50 }],
    };
    for (const v of nudgeIdea(close)) {
      const c = v.idea.buyWhen[0]!;
      if (c.kind === "averageCrossesAbove") expect(c.fastDays).toBeLessThan(c.slowDays);
    }
  });

  it("has nothing to nudge for number-free rules", () => {
    expect(
      nudgeIdea({
        ...idea,
        buyWhen: [{ kind: "macdCrossesAbove" }],
        sellWhen: [],
        stopLossPercent: null,
      }),
    ).toEqual([]);
  });
});

describe("yearlyReturns", () => {
  it("chains each year's last value", () => {
    const pts: EquityPoint[] = [
      { date: "2020-01-02", equity: 100, cash: 0, positions: 0, benchmark: 100 },
      { date: "2020-12-31", equity: 110, cash: 0, positions: 0, benchmark: 120 },
      { date: "2021-06-01", equity: 99, cash: 0, positions: 0, benchmark: 120 },
      { date: "2021-12-31", equity: 121, cash: 0, positions: 0, benchmark: 108 },
    ];
    const y = yearlyReturns(pts);
    expect(y.map((x) => x.year)).toEqual(["2020", "2021"]);
    expect(y[0]!.strategy).toBeCloseTo(0.1);
    expect(y[1]!.strategy).toBeCloseTo(0.1);
    expect(y[1]!.holding).toBeCloseTo(-0.1);
  });
});

describe("checks", () => {
  it("flags a collapse in the later years", () => {
    expect(holdUpCheck(run({ is: { sharpe: 1.2 }, oos: { sharpe: 0.2 } })).status).toBe("fail");
    expect(holdUpCheck(run({ is: { sharpe: 1.0 }, oos: { sharpe: 0.6 } })).status).toBe("warn");
    expect(holdUpCheck(run()).status).toBe("pass");
  });

  it("wants enough trades", () => {
    expect(tradesCheck(run({ full: { tradeCount: 6 } })).status).toBe("fail");
    expect(tradesCheck(run({ full: { tradeCount: 15 } })).status).toBe("warn");
    expect(tradesCheck(run()).status).toBe("pass");
  });

  it("fails when nearby settings stop working", () => {
    const base = run();
    const good = { label: "a", run: run() };
    const bad = { label: "b → 40 days", run: run({ full: { totalReturn: -0.1, cagr: -0.01 } }) };
    expect(nudgeCheck(base, [good, good, good, bad]).status).toBe("pass");
    expect(nudgeCheck(base, [good, bad]).status).toBe("warn");
    const fail = nudgeCheck(base, [good, bad, bad, bad]);
    expect(fail.status).toBe("fail");
    expect(fail.text).toContain("b → 40 days");
  });

  it("notices when one year carries everything", () => {
    const lucky = [
      { year: "2019", strategy: 0.01, holding: 0.1 },
      { year: "2020", strategy: 0.8, holding: 0.15 },
      { year: "2021", strategy: -0.02, holding: 0.2 },
      { year: "2022", strategy: 0.02, holding: -0.1 },
    ];
    const c = luckyYearCheck(lucky);
    expect(c.status).toBe("warn");
    expect(c.text).toContain("2020");
    const steady = lucky.map((y) => ({ ...y, strategy: 0.08 }));
    expect(luckyYearCheck(steady).status).toBe("pass");
  });

  it("tries the rules on other tickers", () => {
    const base = run();
    expect(otherTickersCheck(base, []).status).toBe("skip");
    expect(
      otherTickersCheck(base, [
        { symbol: "QQQ", run: run() },
        { symbol: "IWM", run: run({ full: { totalReturn: -0.2 } }) },
        { symbol: "DIA", run: run() },
      ]).status,
    ).toBe("pass");
    expect(
      otherTickersCheck(base, [{ symbol: "QQQ", run: run({ full: { totalReturn: -0.2 } }) }])
        .status,
    ).toBe("fail");
  });
});

describe("overfitReport", () => {
  it("calls a robust idea low risk", () => {
    const r = overfitReport({
      base: run(),
      nudges: [{ label: "a", run: run() }],
      others: [{ symbol: "QQQ", run: run() }],
      years: ["2019", "2020", "2021"].map((year) => ({ year, strategy: 0.07, holding: 0.06 })),
    });
    expect(r.risk).toBe("low");
  });

  it("calls a later-years collapse high risk, whatever else passes", () => {
    const r = overfitReport({
      base: run({ is: { sharpe: 1.5 }, oos: { sharpe: 0.1 } }),
      nudges: [{ label: "a", run: run() }],
      others: [{ symbol: "QQQ", run: run() }],
      years: [],
    });
    expect(r.risk).toBe("high");
  });
});
