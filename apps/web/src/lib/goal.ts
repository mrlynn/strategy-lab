import "server-only";
import { getGoal, readyMyStockSymbols } from "@strategy-lab/db";
import {
  blendCloses,
  goalHistory,
  rateNeeded,
  yearsAtRate,
  type GoalHistory,
} from "@strategy-lab/engine";
import { DEFAULT_GOAL, normalizeGoal, sp500Member, type GoalSettings } from "@strategy-lab/shared";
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
  asOf: string | null;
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

  const pathSymbols = GOAL_PATHS.flatMap((p) => p.symbols);
  const adjusted = await loadAdjusted([...new Set([...pathSymbols, ...candidateSymbols])]);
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

  return {
    goal,
    saved: saved != null,
    needed: [3, 5, 7, 10].map((years) => ({ years, rate: rateNeeded(input, years) })),
    savingOnlyYears: goal.monthly > 0 ? yearsAtRate(input, 0) : null,
    paths,
    candidates,
    suggested,
    asOf: spy?.dates.at(-1) ?? null,
  };
}
