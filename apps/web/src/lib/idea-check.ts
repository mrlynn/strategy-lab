import "server-only";
import {
  dataCoverage,
  loadBars,
  loadCorporateActions,
  readyMyStockSymbols,
} from "@strategy-lab/db";
import {
  compileIdea,
  describeStrategy,
  nudgeIdea,
  overfitReport,
  resolveParameters,
  runBacktest,
  yearlyReturns,
  type OverfitReport,
  type RunSummary,
  type YearReturn,
} from "@strategy-lab/engine";
import type {
  BacktestResult,
  ChartDataset,
  Fact,
  Idea,
  RunMetrics,
  StrategySpec,
} from "@strategy-lab/shared";
import { withTestingDefaults } from "@strategy-lab/shared";
import { equityChart } from "./ai/charts";
import { Sheet } from "./ai/sheet";
import { pct, signedPct } from "./format";
import { getDb } from "./db";
import { loadSettings } from "./settings";

/**
 * Idea → tested strategy, all at once and without saving anything: compile
 * the idea into rules, backtest it over every day its tickers share, then run
 * the overfitting checks (nearby settings, other tickers, year by year).
 */

export interface IdeaCheck {
  idea: Idea;
  /** The rules in plain English. */
  rules: string[];
  /** The exact JSON strategy the backtester ran. */
  spec: StrategySpec;
  range: { start: string; end: string };
  outOfSampleStart: string;
  benchmark: string;
  metrics: { full: RunMetrics; inSample: RunMetrics | null; outOfSample: RunMetrics | null };
  holding: { full: RunMetrics; inSample: RunMetrics | null; outOfSample: RunMetrics | null };
  verdict: { level: string; headline: string };
  report: OverfitReport;
  nudges: { label: string; cagr: number | null; worked: boolean }[];
  others: { symbol: string; cagr: number | null; holdingCagr: number | null }[];
  years: YearReturn[];
  chart: ChartDataset;
}

export type IdeaCheckOutcome =
  { ok: true; check: IdeaCheck } | { ok: false; error: string; missing?: string[] };

/** Broad funds to try an idea on, before the person's own stocks. */
const OTHER_CANDIDATES = ["SPY", "QQQ", "DIA", "IWM"];

const summary = (r: BacktestResult): RunSummary => ({
  full: r.metrics.full,
  inSample: r.metrics.inSample,
  outOfSample: r.metrics.outOfSample,
  benchmarkFull: r.benchmark.metrics.full,
});

/**
 * The idea's strategy with the person's testing defaults (money, costs). An
 * idea about one ticker is measured against just holding that same ticker,
 * since the question is whether timing it beats owning it; ideas over
 * several tickers use the usual benchmark.
 */
export function ideaSpec(
  idea: Idea,
  testing: Parameters<typeof withTestingDefaults>[1],
): { spec: StrategySpec; notes: string[] } {
  const compiled = compileIdea(idea);
  const spec = withTestingDefaults(compiled.spec, testing);
  const syms = spec.universe.type === "symbols" ? spec.universe.symbols : [];
  return {
    spec: syms.length === 1 ? { ...spec, benchmark: syms[0]! } : spec,
    notes: compiled.notes,
  };
}

export async function checkIdea(idea: Idea): Promise<IdeaCheckOutcome> {
  const settings = await loadSettings();
  const compiled = ideaSpec(idea, settings.testing);
  const spec = compiled.spec;
  const db = getDb();
  const syms = spec.universe.type === "symbols" ? spec.universe.symbols : [];
  const needed = [...new Set([...syms, spec.benchmark])];
  const cov = await dataCoverage(db, needed);
  const missing = needed.filter((s) => !cov.some((c) => c.symbol === s));
  if (missing.length)
    return {
      ok: false,
      error: `No stored prices for ${missing.join(", ")} yet. Open ${missing.length > 1 ? "their pages" : "its page"} once to download them, then try again.`,
      missing,
    };
  const start = cov
    .map((c) => c.first)
    .sort()
    .at(-1)!;
  const end = cov.map((c) => c.last).sort()[0]!;
  if (start >= end) return { ok: false, error: "These tickers don't share any dates to test on." };

  // Other tickers: broad funds, then the person's own stocks, with about as much history.
  const mine = await readyMyStockSymbols(db);
  const candidates = [...new Set([...OTHER_CANDIDATES, ...mine])].filter((s) => !syms.includes(s));
  const otherCov = await dataCoverage(db, candidates);
  const startMs = Date.parse(start);
  const others = candidates
    .filter((s) => {
      const c = otherCov.find((x) => x.symbol === s);
      return c && Date.parse(c.first) <= startMs + 365 * 86_400_000 && c.last >= end;
    })
    .slice(0, syms.length > 1 ? 3 : 4);

  const now = new Date();
  const all = [...new Set([...needed, ...others])];
  const [bars, actions] = await Promise.all([
    loadBars(db, all, { to: end }, now),
    loadCorporateActions(db, all, now),
  ]);
  const range = { start, end };
  const base = runBacktest({ spec, bars, actions, range });
  const oosStart = base.outOfSampleStart;
  const run = (s: StrategySpec) =>
    runBacktest({ spec: s, bars, actions, range, outOfSampleStart: oosStart });

  const nudgeRuns: { label: string; run: RunSummary }[] = [];
  for (const n of nudgeIdea(idea)) {
    try {
      const s = ideaSpec(n.idea, settings.testing).spec;
      nudgeRuns.push({ label: n.label, run: summary(run(s)) });
    } catch {
      /* a nudge that doesn't compile is skipped, not counted */
    }
  }
  const otherRuns: { symbol: string; run: RunSummary }[] = [];
  for (const symbol of others) {
    try {
      const s = ideaSpec({ ...idea, symbols: [symbol] }, settings.testing).spec;
      otherRuns.push({ symbol, run: summary(run(s)) });
    } catch {
      /* skipped */
    }
  }
  const years = yearlyReturns(base.equity);
  const baseSummary = summary(base);
  const report = overfitReport({ base: baseSummary, nudges: nudgeRuns, others: otherRuns, years });

  let rules: string[];
  try {
    rules = describeStrategy(spec, resolveParameters(spec));
  } catch {
    rules = [];
  }
  const worked = (r: RunSummary) =>
    r.full.totalReturn > 0 &&
    ((baseSummary.full.sharpe ?? 0) <= 0 ||
      (r.full.sharpe ?? 0) >= (baseSummary.full.sharpe ?? 0) * 0.5);

  return {
    ok: true,
    check: {
      idea: { ...idea, symbols: syms },
      rules: [...rules, ...compiled.notes],
      spec,
      range: base.range,
      outOfSampleStart: oosStart,
      benchmark: base.benchmark.symbol,
      metrics: base.metrics,
      holding: base.benchmark.metrics,
      verdict: { level: base.verdict.level, headline: base.verdict.headline },
      report,
      nudges: nudgeRuns.map((n) => ({
        label: n.label,
        cagr: n.run.full.cagr,
        worked: worked(n.run),
      })),
      others: otherRuns.map((o) => ({
        symbol: o.symbol,
        cagr: o.run.full.cagr,
        holdingCagr: o.run.benchmarkFull.cagr,
      })),
      years,
      chart: {
        ...equityChart(
          `“${idea.name}”: account value against just holding ${base.benchmark.symbol}`,
          base.equity,
          base.benchmark.symbol,
          oosStart,
        ),
        id: "D1",
      } as ChartDataset,
    },
  };
}

const line = (m: IdeaCheck["metrics"]["full"] | null) =>
  m
    ? `${signedPct(m.cagr)} a year, ${signedPct(m.totalReturn)} in total, worst drop ${pct(m.maxDrawdown)}, ${m.tradeCount} trades (${m.startDate} to ${m.endDate})`
    : "—";

/** The check as numbered facts, for the model to explain and cite. */
export function checkFacts(c: IdeaCheck): Fact[] {
  const sheet = new Sheet();
  sheet.source = "Idea test";
  sheet.add("The rules", c.rules.join(" "));
  sheet.add("Whole period", line(c.metrics.full));
  sheet.add(`Just holding ${c.benchmark}, whole period`, line(c.holding.full));
  sheet.add("Earlier years (in-sample)", line(c.metrics.inSample));
  sheet.add(
    `Later years it wasn't tuned on (out-of-sample, from ${c.outOfSampleStart})`,
    line(c.metrics.outOfSample),
  );
  sheet.add(`Just holding ${c.benchmark}, later years`, line(c.holding.outOfSample));
  sheet.add("The backtester's verdict", c.verdict.headline);
  sheet.add("Overfitting risk (the app's checks)", `${c.report.risk}. ${c.report.headline}`);
  for (const k of c.report.checks)
    sheet.add(
      `Check: ${k.title}`,
      `${k.status === "pass" ? "passed" : k.status === "warn" ? "watch" : k.status === "fail" ? "failed" : "not checked"}. ${k.text}`,
    );
  return sheet.facts;
}
