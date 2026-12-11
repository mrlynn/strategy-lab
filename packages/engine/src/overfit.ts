import type { EquityPoint, Idea, IdeaCondition, RunMetrics } from "@strategy-lab/shared";

/**
 * "Is it overfit?" in plain words. A backtest can look great only because its
 * numbers happen to fit the past. These checks look at the same idea from a
 * few other angles (the later years it wasn't tuned on, nearby settings, other
 * tickers, one lucky year) and say how much of the result is likely to last.
 * Everything here is arithmetic on backtests the caller already ran.
 */

export type CheckStatus = "pass" | "warn" | "fail" | "skip";

export interface OverfitCheck {
  key: "holdUp" | "trades" | "nudges" | "luckyYear" | "otherTickers";
  title: string;
  status: CheckStatus;
  /** One or two plain sentences, with the numbers behind them. */
  text: string;
}

export type OverfitRisk = "low" | "medium" | "high";

export interface OverfitReport {
  risk: OverfitRisk;
  headline: string;
  checks: OverfitCheck[];
}

/** What a check needs from one backtest. */
export interface RunSummary {
  full: RunMetrics;
  inSample: RunMetrics | null;
  outOfSample: RunMetrics | null;
  /** Just holding the benchmark over the same days. */
  benchmarkFull: RunMetrics;
}

export interface YearReturn {
  year: string;
  strategy: number;
  holding: number;
}

// ---------- Nearby settings ----------

export interface IdeaNudge {
  /** "50-day average → 40 days" */
  label: string;
  idea: Idea;
}

const round = (v: number) => Math.round(v);
const roundPct = (v: number) => Math.round(v * 10) / 10;

/**
 * The idea with each of its numbers moved a little (about a fifth either way,
 * RSI levels by 5 points), one number at a time. A real pattern should still
 * mostly work at 40 or 60 days if it works at 50.
 */
export function nudgeIdea(idea: Idea, share = 0.2): IdeaNudge[] {
  const out: IdeaNudge[] = [];
  const seen = new Set<string>();
  const push = (label: string, next: Idea) => {
    const key = JSON.stringify([
      next.buyWhen,
      next.sellWhen,
      next.stopLossPercent,
      next.trailingStopPercent,
      next.takeProfitPercent,
      next.maxDaysHeld,
    ]);
    if (
      seen.has(key) ||
      key ===
        JSON.stringify([
          idea.buyWhen,
          idea.sellWhen,
          idea.stopLossPercent,
          idea.trailingStopPercent,
          idea.takeProfitPercent,
          idea.maxDaysHeld,
        ])
    )
      return;
    seen.add(key);
    out.push({ label, idea: next });
  };
  const factors = [1 - share, 1 + share];

  const condFields = (
    c: IdeaCondition,
  ): { field: string; word: string; kind: "days" | "pct" | "level" }[] => {
    switch (c.kind) {
      case "averageCrossesAbove":
      case "averageCrossesBelow":
        return [
          { field: "fastDays", word: "fast average", kind: "days" },
          { field: "slowDays", word: "slow average", kind: "days" },
        ];
      case "rsiAbove":
      case "rsiBelow":
        return [{ field: "level", word: "RSI level", kind: "level" }];
      case "droppedPercent":
      case "rosePercent":
        return [
          {
            field: "percent",
            word: c.kind === "droppedPercent" ? "drop size" : "rise size",
            kind: "pct",
          },
          { field: "days", word: "days for the move", kind: "days" },
        ];
      case "macdCrossesAbove":
      case "macdCrossesBelow":
      case "belowLowerBand":
      case "aboveUpperBand":
        return [];
      case "newHigh":
        return [{ field: "days", word: "new-high stretch", kind: "days" }];
      case "newLow":
        return [{ field: "days", word: "new-low stretch", kind: "days" }];
      default:
        return [{ field: "days", word: "average", kind: "days" }];
    }
  };

  for (const side of ["buyWhen", "sellWhen"] as const) {
    idea[side].forEach((c, i) => {
      for (const f of condFields(c)) {
        const v = (c as unknown as Record<string, number>)[f.field]!;
        const candidates =
          f.kind === "level"
            ? [v - 5, v + 5]
            : factors.map((k) => (f.kind === "days" ? round(v * k) : roundPct(v * k)));
        for (const nv of candidates) {
          const min =
            f.kind === "days"
              ? f.field === "days" && (c.kind === "droppedPercent" || c.kind === "rosePercent")
                ? 1
                : 2
              : 0.5;
          const max = f.kind === "level" ? 99 : f.kind === "days" ? 300 : 500;
          const bounded = Math.min(max, Math.max(min, nv));
          if (bounded === v) continue;
          const nc = { ...c, [f.field]: bounded } as IdeaCondition;
          if (
            (nc.kind === "averageCrossesAbove" || nc.kind === "averageCrossesBelow") &&
            nc.fastDays >= nc.slowDays
          )
            continue;
          const list = idea[side].map((x, k) => (k === i ? nc : x));
          const unit = f.kind === "days" ? " days" : f.kind === "pct" ? "%" : "";
          push(`${side === "buyWhen" ? "Buy" : "Sell"} ${f.word} ${v}${unit} → ${bounded}${unit}`, {
            ...idea,
            [side]: list,
          });
        }
      }
    });
  }

  const stops = [
    ["stopLossPercent", "Stop loss", "%"],
    ["trailingStopPercent", "Trailing stop", "%"],
    ["takeProfitPercent", "Take profit", "%"],
    ["maxDaysHeld", "Days held", " days"],
  ] as const;
  for (const [field, word, unit] of stops) {
    const v: number | null = idea[field];
    if (v == null) continue;
    for (const k of factors) {
      const nv: number =
        field === "maxDaysHeld" ? Math.max(1, round(v * k)) : Math.max(0.5, roundPct(v * k));
      if (nv === v) continue;
      push(`${word} ${v}${unit} → ${nv}${unit}`, { ...idea, [field]: nv });
    }
  }
  return out.slice(0, 16);
}

// ---------- Year by year ----------

/** Each calendar year's return for the strategy and for just holding, from the equity curve. */
export function yearlyReturns(equity: readonly EquityPoint[]): YearReturn[] {
  const out: YearReturn[] = [];
  if (equity.length < 2) return out;
  let prev = equity[0]!;
  for (let i = 1; i < equity.length; i++) {
    const p = equity[i]!;
    const last = i === equity.length - 1 || equity[i + 1]!.date.slice(0, 4) !== p.date.slice(0, 4);
    if (!last) continue;
    if (prev.equity > 0 && prev.benchmark > 0)
      out.push({
        year: p.date.slice(0, 4),
        strategy: p.equity / prev.equity - 1,
        holding: p.benchmark / prev.benchmark - 1,
      });
    prev = p;
  }
  return out;
}

// ---------- The report ----------

const pct = (x: number | null | undefined, digits = 1) =>
  x == null ? "n/a" : `${(x * 100).toFixed(digits)}%`;
const signed = (x: number | null | undefined) =>
  x == null ? "n/a" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;

/** Did a run "work"? Made money, and kept at least half the original's steadiness (Sharpe). */
function works(r: RunSummary, base: RunSummary): boolean {
  if (r.full.totalReturn <= 0) return false;
  const bs = base.full.sharpe ?? 0;
  if (bs <= 0) return true;
  return (r.full.sharpe ?? 0) >= bs * 0.5;
}

export function holdUpCheck(base: RunSummary): OverfitCheck {
  const title = "Held up on the later years it wasn't tuned on";
  const is = base.inSample;
  const oos = base.outOfSample;
  if (!is || !oos)
    return {
      key: "holdUp",
      title,
      status: "skip",
      text: "There isn't enough history to keep a later stretch apart, so this can't be checked.",
    };
  const words = `Earlier years: ${signed(is.cagr)} a year (Sharpe ${is.sharpe?.toFixed(2) ?? "n/a"}). Later years: ${signed(oos.cagr)} a year (Sharpe ${oos.sharpe?.toFixed(2) ?? "n/a"}).`;
  const iss = is.sharpe ?? 0;
  const oss = oos.sharpe ?? 0;
  if ((iss > 0.3 && oss < iss * 0.5) || (oos.totalReturn < 0 && is.totalReturn > 0))
    return {
      key: "holdUp",
      title,
      status: "fail",
      text: `${words} It did much worse once it met years it hadn't seen. That's the classic sign of rules that fit the past, not something lasting.`,
    };
  if (iss > 0.3 && oss < iss * 0.75)
    return {
      key: "holdUp",
      title,
      status: "warn",
      text: `${words} It still worked later, but noticeably less well.`,
    };
  return {
    key: "holdUp",
    title,
    status: "pass",
    text: `${words} The later years look about as good or better, which is what you want to see.`,
  };
}

export function tradesCheck(base: RunSummary): OverfitCheck {
  const n = base.full.tradeCount;
  const title = "Enough trades to tell skill from luck";
  if (n < 10)
    return {
      key: "trades",
      title,
      status: "fail",
      text: `Only ${n} finished trades. A handful of trades can look great by pure chance, so these numbers are closer to anecdotes than evidence.`,
    };
  if (n < 25)
    return {
      key: "trades",
      title,
      status: "warn",
      text: `${n} finished trades. That's something, but two or three lucky trades could still be carrying the result.`,
    };
  return {
    key: "trades",
    title,
    status: "pass",
    text: `${n} finished trades, enough that no single trade decides the result.`,
  };
}

export function nudgeCheck(
  base: RunSummary,
  nudges: readonly { label: string; run: RunSummary }[],
): OverfitCheck {
  const title = "Still works with slightly different numbers";
  if (!nudges.length)
    return {
      key: "nudges",
      title,
      status: "skip",
      text: "The rules have no numbers to move (for example a MACD cross), so there's nothing to nudge.",
    };
  if (base.full.totalReturn <= 0)
    return {
      key: "nudges",
      title,
      status: "skip",
      text: "The idea lost money as written, so there's no result to protect.",
    };
  const ok = nudges.filter((n) => works(n.run, base));
  const share = ok.length / nudges.length;
  const cagrs = nudges.map((n) => n.run.full.cagr ?? 0);
  const range = `With nudged numbers it made between ${signed(Math.min(...cagrs))} and ${signed(Math.max(...cagrs))} a year (as written: ${signed(base.full.cagr)}).`;
  const bad = nudges.filter((n) => !works(n.run, base)).slice(0, 2);
  const which = bad.length
    ? ` It stopped working with: ${bad.map((b) => b.label).join("; ")}.`
    : "";
  if (share >= 0.75)
    return {
      key: "nudges",
      title,
      status: "pass",
      text: `${ok.length} of ${nudges.length} nearby versions still worked. ${range}`,
    };
  if (share >= 0.5)
    return {
      key: "nudges",
      title,
      status: "warn",
      text: `Only ${ok.length} of ${nudges.length} nearby versions still worked. ${range}${which}`,
    };
  return {
    key: "nudges",
    title,
    status: "fail",
    text: `Just ${ok.length} of ${nudges.length} nearby versions still worked. The exact numbers seem to matter a lot, which usually means they were lucky picks. ${range}${which}`,
  };
}

export function luckyYearCheck(years: readonly YearReturn[]): OverfitCheck {
  const title = "Not just one lucky year";
  if (years.length < 3)
    return {
      key: "luckyYear",
      title,
      status: "skip",
      text: "Fewer than three years of results, so this can't be checked.",
    };
  const growth = years.reduce((g, y) => g * (1 + y.strategy), 1);
  if (growth <= 1)
    return {
      key: "luckyYear",
      title,
      status: "skip",
      text: "It didn't grow the account overall, so there's no gain to trace.",
    };
  const best = years.reduce((b, y) => (y.strategy > b.strategy ? y : b));
  const share = Math.log(1 + best.strategy) / Math.log(growth);
  const rest = years.filter((y) => y !== best);
  const restGrowth = rest.reduce((g, y) => g * (1 + y.strategy), 1);
  const restHold = rest.reduce((g, y) => g * (1 + y.holding), 1);
  const restCagr = restGrowth ** (1 / rest.length) - 1;
  const restHoldCagr = restHold ** (1 / rest.length) - 1;
  const beatYears = years.filter((y) => y.strategy > y.holding).length;
  const words = `Its best year was ${best.year} (${signed(best.strategy)}). Without it, the other years averaged ${signed(restCagr)} a year against ${signed(restHoldCagr)} for just holding. It beat holding in ${beatYears} of ${years.length} years.`;
  if (share > 0.6 || restCagr <= 0)
    return {
      key: "luckyYear",
      title,
      status: "warn",
      text: `${words} Most of the gain came from that one year, so the result leans on a single stretch.`,
    };
  return {
    key: "luckyYear",
    title,
    status: "pass",
    text: `${words} The gains are spread across years.${beatYears / years.length < 0.4 ? " But it trailed just holding in most years, so even if the pattern is real, simply holding may be the better deal." : ""}`,
  };
}

export function otherTickersCheck(
  base: RunSummary,
  others: readonly { symbol: string; run: RunSummary }[],
): OverfitCheck {
  const title = "Works on other tickers too";
  if (!others.length)
    return {
      key: "otherTickers",
      title,
      status: "skip",
      text: "No other tickers with enough stored prices to try it on.",
    };
  const ok = others.filter((o) => works(o.run, base));
  const list = others
    .map(
      (o) =>
        `${o.symbol} ${signed(o.run.full.cagr)} a year${works(o.run, base) ? "" : " (didn't work)"}`,
    )
    .join(", ");
  const share = ok.length / others.length;
  const status: CheckStatus = share >= 0.6 ? "pass" : share > 0 ? "warn" : "fail";
  const tail =
    status === "pass"
      ? "The idea seems to capture something general, not a quirk of one chart."
      : status === "warn"
        ? "Mixed: it may suit some kinds of stocks better than others."
        : "It only worked on the ticker it was written for, which is a warning sign.";
  return {
    key: "otherTickers",
    title,
    status,
    text: `Same rules on other tickers: ${list}. ${tail}`,
  };
}

const HEADLINES: Record<OverfitRisk, string> = {
  low: "The result held up from every angle checked: later years, nearby settings and other tickers. That doesn't promise future gains, but it isn't just a fit to the past.",
  medium:
    "Part of the result looks fragile. Read the checks marked Watch before trusting it with real money.",
  high: "The result looks tuned to the past more than it looks like a lasting pattern. Treat the good numbers with real suspicion.",
};

/** Puts the checks together into one plain verdict. */
export function overfitReport(input: {
  base: RunSummary;
  nudges: readonly { label: string; run: RunSummary }[];
  others: readonly { symbol: string; run: RunSummary }[];
  years: readonly YearReturn[];
}): OverfitReport {
  const checks = [
    holdUpCheck(input.base),
    tradesCheck(input.base),
    nudgeCheck(input.base, input.nudges),
    luckyYearCheck(input.years),
    otherTickersCheck(input.base, input.others),
  ];
  const fails = checks.filter((c) => c.status === "fail").length;
  const warns = checks.filter((c) => c.status === "warn").length;
  const holdUpFailed = checks[0]!.status === "fail";
  const nudgesFailed = checks[2]!.status === "fail";
  const score = fails * 2 + warns;
  const risk: OverfitRisk =
    holdUpFailed || nudgesFailed || score >= 3 ? "high" : score >= 1 ? "medium" : "low";
  let headline = HEADLINES[risk];
  if (input.base.full.tradeCount === 0)
    headline =
      "It never traded, so there's nothing to judge. Check that the buy rules can actually be true together.";
  return { risk, headline, checks };
}

/** "per year +8.1%, worst drop -21.0%" for a check's summary lines. */
export function runLine(m: RunMetrics | null | undefined): string {
  if (!m) return "n/a";
  return `${signed(m.cagr)} a year, worst drop ${pct(m.maxDrawdown)}, ${m.tradeCount} trades`;
}
