import "server-only";
import { getGoal, readyMyStockSymbols } from "@strategy-lab/db";
import {
  blendCloses,
  blendMany,
  goalHistory,
  rateNeeded,
  yearsAtRate,
  type GoalHistory,
} from "@strategy-lab/engine";
import {
  DEFAULT_GOAL,
  DEFAULT_MIX_SPLITS,
  MAX_MIX_PICKS,
  normalizeGoal,
  sp500Member,
  type GoalSettings,
} from "@strategy-lab/shared";
import { getDb } from "./db";
import { ETF_NAMES } from "./format";
import { loadPortfolio } from "./holdings";
import { loadAdjusted } from "./prices";

/** The broad paths most people choose between, safest first. */
export const GOAL_PATHS = [
  {
    id: "cash",
    label: "Cash",
    what: "A savings account or a Treasury bill fund (BIL). Your balance almost never goes down.",
    symbols: ["BIL"],
    assumed: 0.03,
  },
  {
    id: "bonds",
    label: "Bonds",
    what: "A fund holding thousands of government and company loans (AGG). Small ups and downs.",
    symbols: ["AGG"],
    assumed: 0.04,
  },
  {
    id: "balanced",
    label: "Balanced mix",
    what: "60% in an S&P 500 fund and 40% in bonds, kept at that split. A classic middle road.",
    symbols: ["SPY", "AGG"],
    assumed: 0.07,
  },
  {
    id: "sp500",
    label: "S&P 500 fund",
    what: "One fund that owns the 500 biggest US companies (SPY). The usual yardstick.",
    symbols: ["SPY"],
    assumed: 0.1,
  },
  {
    id: "aggressive",
    label: "Aggressive",
    what: "A fund of 100 big, mostly tech companies (QQQ). Bigger swings both ways.",
    symbols: ["QQQ"],
    assumed: 0.12,
  },
] as const;

export type GoalPathId = (typeof GOAL_PATHS)[number]["id"];

export interface GoalPathView {
  id: GoalPathId;
  label: string;
  what: string;
  symbols: readonly string[];
  /** From real prices, when the app has them. */
  history: GoalHistory | null;
  /** The rough long-run rate used when there's no history here. */
  assumed: number;
  assumedYears: number | null;
  /** Tickers whose prices still need downloading. */
  missing: string[];
}

export interface CandidateView {
  symbol: string;
  name: string | null;
  isFund: boolean;
  why: "owned" | "mine" | "picked";
  history: GoalHistory | null;
  /** SPY over exactly the same years, for a fair comparison. */
  spySame: GoalHistory | null;
}

/** Picks need this many years of prices to be part of a mix. */
export const MIX_MIN_YEARS = 5;
/** Mixes are set back to their split once a year. */
const REBALANCE_DAYS = 252;

export interface MixPick {
  symbol: string;
  name: string | null;
  /** used: in the mixes; short: too few years of prices; missing: no prices yet. */
  status: "used" | "short" | "missing";
  /** Years of prices the app has for it. */
  years: number | null;
}

export interface MixRow {
  /** Percent in the S&P 500 fund. */
  split: number;
  label: string;
  history: GoalHistory | null;
}

export interface MixView {
  picks: MixPick[];
  /** True when the picks were suggested from what you own and research, not chosen. */
  suggestedPicks: boolean;
  splits: number[];
  /** The years every mix was replayed over (the same for all, so they compare fairly). */
  window: { from: string; to: string; years: number } | null;
  rows: MixRow[];
  /** Tickers offered as quick picks: what you own, your stocks, what you research. */
  choices: string[];
}

export function mixLabel(split: number): string {
  if (split >= 100) return "All S&P 500";
  if (split <= 0) return "All your picks";
  return `${split}% S&P 500 + ${100 - split}% your picks`;
}

export interface GoalView {
  goal: GoalSettings;
  saved: boolean;
  /** Yearly growth needed to get there in 3, 5, 7 and 10 years. */
  needed: { years: number; rate: number | null }[];
  /** Years with no growth at all (only monthly adds), null without them. */
  savingOnlyYears: number | null;
  paths: GoalPathView[];
  candidates: CandidateView[];
  /** The candidates that were suggested, not picked (when none are saved). */
  suggested: boolean;
  mix: MixView;
  asOf: string | null;
  /** What you own today (holdings at the latest close plus cash), null when nothing is entered. */
  owned: { worth: number; asOf: string | null } | null;
}

const series = (s: { dates: string[]; adj: { c: number[] } }) => ({
  dates: s.dates,
  closes: s.adj.c,
});

/** Everything the "My goal" page shows. */
export async function loadGoalView(): Promise<GoalView> {
  const db = getDb();
  const [saved, pf, mine] = await Promise.all([
    getGoal(db),
    loadPortfolio(),
    readyMyStockSymbols(db),
  ]);
  const goal = saved ?? normalizeGoal(DEFAULT_GOAL);
  const owned = [...new Set(pf.rows.map((r) => r.holding.symbol))].filter(
    (s) => s !== "CASH" && !/\s/.test(s),
  );

  const suggested = goal.candidates.length === 0;
  const candidateSymbols = suggested
    ? [...new Set([...owned, ...mine])].filter((s) => s !== "SPY").slice(0, 6)
    : goal.candidates;

  const choices = [...new Set([...owned, ...mine, ...candidateSymbols])].filter((s) => s !== "SPY");
  const pathSymbols = GOAL_PATHS.flatMap((p) => p.symbols);
  const adjusted = await loadAdjusted([
    ...new Set([...pathSymbols, ...candidateSymbols, ...(goal.mix?.picks ?? [])]),
  ]);
  const input = { start: goal.start, target: goal.target, monthly: goal.monthly };

  const paths: GoalPathView[] = GOAL_PATHS.map((p) => {
    const missing = p.symbols.filter((s) => !adjusted.has(s));
    let history: GoalHistory | null = null;
    if (!missing.length) {
      const s =
        p.id === "balanced"
          ? blendCloses(series(adjusted.get("SPY")!), series(adjusted.get("AGG")!), 0.6)
          : series(adjusted.get(p.symbols[0])!);
      history = goalHistory(s.dates, s.closes, input);
    }
    return {
      id: p.id,
      label: p.label,
      what: p.what,
      symbols: p.symbols,
      history,
      assumed: p.assumed,
      assumedYears: yearsAtRate(input, p.assumed),
      missing,
    };
  });

  const spy = adjusted.get("SPY");
  const candidates: CandidateView[] = candidateSymbols.map((symbol) => {
    const s = adjusted.get(symbol);
    const history = s ? goalHistory(s.dates, s.adj.c, input) : null;
    let spySame: GoalHistory | null = null;
    if (s && spy) {
      const from = spy.dates.findIndex((d) => d >= s.dates[0]!);
      if (from >= 0) spySame = goalHistory(spy.dates.slice(from), spy.adj.c.slice(from), input);
    }
    const isFund = symbol in ETF_NAMES || ["BIL", "AGG", "BND", "VTI", "VOO"].includes(symbol);
    return {
      symbol,
      name: ETF_NAMES[symbol] ?? sp500Member(symbol)?.name ?? null,
      isFund,
      why: owned.includes(symbol) ? "owned" : mine.includes(symbol) ? "mine" : "picked",
      history,
      spySame,
    };
  });

  const mix = buildMixes(goal, adjusted, candidateSymbols, choices);

  return {
    goal,
    saved: saved != null,
    needed: [3, 5, 7, 10].map((years) => ({ years, rate: rateNeeded(input, years) })),
    savingOnlyYears: goal.monthly > 0 ? yearsAtRate(input, 0) : null,
    paths,
    candidates,
    suggested,
    mix,
    asOf: spy?.dates.at(-1) ?? null,
    owned:
      pf.rows.length || pf.totals.cash
        ? { worth: pf.totals.value + pf.totals.cash, asOf: pf.asOf }
        : null,
  };
}

type Adjusted = Awaited<ReturnType<typeof loadAdjusted>>;

const yearsOf = (dates: readonly string[]) =>
  (Date.parse(dates.at(-1)!) - Date.parse(dates[0]!)) / (365.25 * 86_400_000);

/**
 * "70% S&P 500 + 30% your picks" and the other splits, each replayed toward the
 * goal over exactly the same years so they compare fairly. Picks share their
 * part equally; the mix is set back to its split once a year.
 */
export function buildMixes(
  goal: GoalSettings,
  adjusted: Adjusted,
  candidateSymbols: readonly string[],
  choices: string[],
): MixView {
  const suggestedPicks = goal.mix == null;
  const wanted = goal.mix
    ? goal.mix.picks
    : candidateSymbols
        .filter((s) => {
          const a = adjusted.get(s);
          return a && yearsOf(a.dates) >= MIX_MIN_YEARS;
        })
        .slice(0, 3);
  const splits = [...(goal.mix?.splits ?? DEFAULT_MIX_SPLITS)].sort((a, b) => b - a);

  const picks: MixPick[] = wanted.slice(0, MAX_MIX_PICKS).map((symbol) => {
    const a = adjusted.get(symbol);
    const years = a ? yearsOf(a.dates) : null;
    return {
      symbol,
      name: ETF_NAMES[symbol] ?? sp500Member(symbol)?.name ?? null,
      status: years == null ? "missing" : years < MIX_MIN_YEARS ? "short" : "used",
      years,
    };
  });
  const used = picks.filter((p) => p.status === "used").map((p) => p.symbol);
  const spy = adjusted.get("SPY");
  const input = { start: goal.start, target: goal.target, monthly: goal.monthly };

  let window: MixView["window"] = null;
  const rows: MixRow[] = splits.map((split) => ({ split, label: mixLabel(split), history: null }));
  if (spy) {
    // Every mix uses the same years: from the day the youngest pick has prices.
    const from = [spy, ...used.map((s) => adjusted.get(s)!)]
      .map((a) => a.dates[0]!)
      .sort()
      .at(-1)!;
    const cut = (a: NonNullable<ReturnType<Adjusted["get"]>>) => {
      const i = a.dates.findIndex((d) => d >= from);
      return { dates: a.dates.slice(i), closes: a.adj.c.slice(i) };
    };
    const spySeries = cut(spy);
    const pickSeries = used.map((s) => cut(adjusted.get(s)!));
    for (const row of rows) {
      if (row.split < 100 && !pickSeries.length) continue;
      const blend = blendMany(
        [
          { ...spySeries, weight: row.split },
          ...pickSeries.map((p) => ({ ...p, weight: (100 - row.split) / pickSeries.length })),
        ],
        { rebalanceEvery: REBALANCE_DAYS },
      );
      row.history = goalHistory(blend.dates, blend.closes, input);
      if (row.history && !window)
        window = {
          from: row.history.firstDate,
          to: row.history.lastDate,
          years: row.history.historyYears,
        };
    }
  }
  return { picks, suggestedPicks, splits, window, rows, choices };
}
