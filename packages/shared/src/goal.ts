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
}

export const DEFAULT_GOAL: GoalSettings = {
  start: 40_000,
  target: 80_000,
  monthly: 0,
  candidates: [],
};

export const MAX_GOAL_CANDIDATES = 12;

const clampMoney = (v: unknown, fallback: number, min: number) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) && n >= min ? Math.min(Math.round(n), 1_000_000_000) : fallback;
};

/** Cleans a saved or posted goal: sane amounts, upper-case unique tickers. */
export function normalizeGoal(input: Partial<GoalSettings> | null | undefined): GoalSettings {
  const start = clampMoney(input?.start, DEFAULT_GOAL.start, 1);
  const target = clampMoney(input?.target, Math.max(DEFAULT_GOAL.target, start * 2), 1);
  const monthly = clampMoney(input?.monthly, 0, 0);
  const candidates = [
    ...new Set(
      (input?.candidates ?? [])
        .map((s) => String(s).trim().toUpperCase())
        .filter((s) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(s)),
    ),
  ].slice(0, MAX_GOAL_CANDIDATES);
  return { start, target, monthly, candidates };
}
