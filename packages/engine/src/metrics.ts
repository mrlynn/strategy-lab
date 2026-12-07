import type {
  EquityPoint,
  PeriodMetrics,
  RunMetrics,
  TradeRecord,
  Verdict,
} from "@strategy-lab/shared";

export const TRADING_DAYS_PER_YEAR = 252;

/**
 * Metrics for a stretch of the equity curve.
 *
 * @param points  daily values, in order
 * @param base    value just before the first point (the starting money, or
 *                the last value of the previous period)
 * @param trades  trades entered in this stretch; only closed ones count
 */
export function computeMetrics(
  points: readonly { date: string; value: number; invested: boolean }[],
  base: number,
  trades: readonly TradeRecord[],
): RunMetrics {
  const n = points.length;
  const returns: number[] = [];
  let prev = base;
  let peak = base;
  let maxDd = 0;
  let underwater = 0;
  let longest = 0;
  let invested = 0;
  for (const p of points) {
    returns.push(prev > 0 ? p.value / prev - 1 : 0);
    prev = p.value;
    if (p.value >= peak) {
      peak = p.value;
      underwater = 0;
    } else {
      underwater++;
      longest = Math.max(longest, underwater);
      maxDd = Math.min(maxDd, p.value / peak - 1);
    }
    if (p.invested) invested++;
  }
  const end = n ? points[n - 1]!.value : base;
  const years = n / TRADING_DAYS_PER_YEAR;
  const mean = returns.reduce((a, b) => a + b, 0) / Math.max(n, 1);
  const variance = n > 1 ? returns.reduce((a, r) => a + (r - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const downside = Math.sqrt(returns.reduce((a, r) => a + Math.min(r, 0) ** 2, 0) / Math.max(n, 1));
  const ann = Math.sqrt(TRADING_DAYS_PER_YEAR);

  const closed = trades.filter((t) => !t.open);
  const wins = closed.filter((t) => t.pnl > 0);
  const losses = closed.filter((t) => t.pnl <= 0);
  const grossWin = wins.reduce((a, t) => a + t.pnl, 0);
  const grossLoss = -losses.reduce((a, t) => a + t.pnl, 0);
  const avg = (xs: TradeRecord[]) =>
    xs.length ? xs.reduce((a, t) => a + t.pnlPct, 0) / xs.length : null;

  return {
    startDate: points[0]?.date ?? "",
    endDate: points[n - 1]?.date ?? "",
    tradingDays: n,
    startEquity: base,
    endEquity: end,
    totalReturn: base > 0 ? end / base - 1 : 0,
    cagr: n >= 20 && base > 0 && end > 0 ? (end / base) ** (1 / years) - 1 : null,
    maxDrawdown: maxDd,
    longestDrawdownDays: longest,
    sharpe: n > 1 && sd > 0 ? (mean / sd) * ann : null,
    sortino: n > 1 && downside > 0 ? (mean / downside) * ann : null,
    winRate: closed.length ? wins.length / closed.length : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    avgWin: avg(wins),
    avgLoss: avg(losses),
    exposure: n ? invested / n : 0,
    tradeCount: closed.length,
  };
}

/** Full, in-sample and out-of-sample metrics from one equity curve. */
export function splitMetrics(
  equity: readonly EquityPoint[],
  initial: number,
  trades: readonly TradeRecord[],
  outOfSampleStart: string,
  pick: (p: EquityPoint) => number,
  invested: (p: EquityPoint) => boolean,
): PeriodMetrics {
  const pts = equity.map((p) => ({ date: p.date, value: pick(p), invested: invested(p) }));
  const k = pts.findIndex((p) => p.date >= outOfSampleStart);
  const split = k === -1 ? pts.length : k;
  const isPts = pts.slice(0, split);
  const oosPts = pts.slice(split);
  const isTrades = trades.filter((t) => t.period === "inSample");
  const oosTrades = trades.filter((t) => t.period === "outOfSample");
  return {
    full: computeMetrics(pts, initial, trades),
    inSample: isPts.length ? computeMetrics(isPts, initial, isTrades) : null,
    outOfSample: oosPts.length
      ? computeMetrics(oosPts, isPts.at(-1)?.value ?? initial, oosTrades)
      : null,
  };
}

const pct = (x: number | null | undefined, digits = 1) =>
  x == null ? "n/a" : `${(x * 100).toFixed(digits)}%`;
const fix = (x: number | null | undefined) => (x == null ? "n/a" : x.toFixed(2));

/**
 * A plain-English reading of the results, aimed at the question "should I
 * trust this?". It checks the things beginners most often miss: too few
 * trades, a collapse after the in-sample period, and not beating buy-and-hold.
 */
export function judge(m: PeriodMetrics, bench: PeriodMetrics, benchSymbol: string): Verdict {
  const details: string[] = [];
  const is = m.inSample;
  const oos = m.outOfSample;
  const bo = bench.outOfSample;
  const trades = m.full.tradeCount;

  if (is && oos) {
    details.push(
      `Training period (in-sample): ${pct(is.cagr)} a year, worst drop ${pct(is.maxDrawdown)}, Sharpe ${fix(is.sharpe)}, ${is.tradeCount} trades.`,
    );
    details.push(
      `Test period (out-of-sample): ${pct(oos.cagr)} a year, worst drop ${pct(oos.maxDrawdown)}, Sharpe ${fix(oos.sharpe)}, ${oos.tradeCount} trades.`,
    );
  }
  if (bo && oos)
    details.push(
      `Just holding ${benchSymbol} in the test period: ${pct(bo.cagr)} a year, worst drop ${pct(bo.maxDrawdown)}, Sharpe ${fix(bo.sharpe)}.`,
    );

  if (trades === 0)
    return {
      level: "info",
      headline: "The strategy never traded, so there's nothing to judge yet.",
      details: [
        ...details,
        "Check that the rules can actually be true together, and that the date range is longer than the warm-up period.",
      ],
    };

  if (trades < 10)
    details.push(
      `Only ${trades} finished trades. With this few, luck dominates: treat every number here as an anecdote.`,
    );

  const collapsed =
    is &&
    oos &&
    (is.sharpe ?? 0) > 0.3 &&
    ((oos.sharpe ?? 0) < (is.sharpe ?? 0) * 0.5 || (oos.totalReturn < 0 && is.totalReturn > 0));
  if (collapsed)
    return {
      level: "warning",
      headline:
        "Results fell apart in the test period. That's the classic sign of overfitting: the rules fit the past, not something lasting.",
      details,
    };

  if (oos && oos.totalReturn <= 0)
    return {
      level: "caution",
      headline:
        "It lost money in the test period. Smaller drops don't help much if the account doesn't grow.",
      details,
    };

  const beat =
    oos &&
    bo &&
    ((oos.cagr ?? -Infinity) >= (bo.cagr ?? Infinity) ||
      (oos.sharpe ?? -Infinity) >= (bo.sharpe ?? Infinity));
  const gentler = oos && bo && oos.maxDrawdown > bo.maxDrawdown * 0.6;
  if (oos && bo && !beat && !gentler)
    return {
      level: "caution",
      headline: `It held up, but simply holding ${benchSymbol} did better with no work. The strategy needs to earn more, or lose much less, to be worth it.`,
      details,
    };

  if (trades < 10)
    return {
      level: "caution",
      headline: "Promising, but there are too few trades to trust it.",
      details,
    };

  return {
    level: "good",
    headline: beat
      ? `It held up on data it wasn't tuned on and kept pace with or beat holding ${benchSymbol}. Worth paper trading.`
      : `It held up on data it wasn't tuned on, with much smaller drops than holding ${benchSymbol}. Worth paper trading if smoother is what you want.`,
    details,
  };
}
