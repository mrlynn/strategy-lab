/** The money goal on the "My goal" page, saved in app_state _id "goal". */
export interface GoalSettings {
  /** Dollars you have to invest now. */
  start: number;
  /** Dollars you'd like it to become. */
  target: number;
  /** Dollars you might add each month (0 for none). */
  monthly: number;
  /** Tickers you're researching toward the goal. */
  candidates: string[];
  /** The mix builder: your own picks and the S&P 500 splits to compare. Null = defaults. */
  mix: GoalMixSettings | null;
}

/** "70% S&P 500 + 30% my picks", for a few splits side by side. */
export interface GoalMixSettings {
  /** Your own picks, sharing the non-S&P part equally. */
  picks: string[];
  /** Percent in the S&P 500 fund for each mix compared, 0 to 100. */
  splits: number[];
}

export const DEFAULT_MIX_SPLITS = [100, 70, 50, 0];
export const MAX_MIX_PICKS = 6;
export const MAX_MIX_SPLITS = 4;

export const DEFAULT_GOAL: GoalSettings = {
  start: 40_000,
  target: 80_000,
  monthly: 0,
  candidates: [],
  mix: null,
};

export const MAX_GOAL_CANDIDATES = 12;

const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const tickers = (list: unknown, max: number) =>
  [
    ...new Set(
      (Array.isArray(list) ? list : [])
        .map((s) => String(s).trim().toUpperCase())
        .filter((s) => TICKER.test(s)),
    ),
  ].slice(0, max);

/** Cleans the mix builder settings: up to 6 picks, up to 4 splits in steps of 5%. */
export function normalizeMix(
  input: Partial<GoalMixSettings> | null | undefined,
): GoalMixSettings | null {
  if (!input) return null;
  const picks = tickers(
    (Array.isArray(input.picks) ? input.picks : []).filter(
      (s) => String(s).trim().toUpperCase() !== "SPY",
    ),
    MAX_MIX_PICKS,
  );
  const splits = [
    ...new Set(
      (Array.isArray(input.splits) ? input.splits : [])
        .map(Number)
        .filter((n) => Number.isFinite(n))
        .map((n) => Math.min(100, Math.max(0, Math.round(n / 5) * 5))),
    ),
  ].slice(0, MAX_MIX_SPLITS);
  return { picks, splits: splits.length ? splits : DEFAULT_MIX_SPLITS };
}

const clampMoney = (v: unknown, fallback: number, min: number) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= min ? Math.min(Math.round(n), 1_000_000_000) : fallback;
};

/** Cleans a saved or posted goal: sane amounts, upper-case unique tickers. */
export function normalizeGoal(input: Partial<GoalSettings> | null | undefined): GoalSettings {
  const start = clampMoney(input?.start, DEFAULT_GOAL.start, 1);
  const target = clampMoney(input?.target, Math.max(DEFAULT_GOAL.target, start * 2), 1);
  const monthly = clampMoney(input?.monthly, 0, 0);
  const candidates = tickers(input?.candidates, MAX_GOAL_CANDIDATES);
  return { start, target, monthly, candidates, mix: normalizeMix(input?.mix) };
}
