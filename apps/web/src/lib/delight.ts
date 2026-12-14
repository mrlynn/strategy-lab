/**
 * The small pure rules behind the app's "moments of delight": which figures
 * can roll, how a rolled figure keeps its formatting, when a strategy has beaten
 * the market in its test period, and which milestones a pot or a goal has
 * reached. No React here, so it is easy to test.
 */

/** A figure split around its one number, so it can be redrawn at any value. */
export interface Figure {
  prefix: string;
  value: number;
  decimals: number;
  grouped: boolean;
  suffix: string;
}

const NUMBER = /^(.*?)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?(.*)$/s;
/** Only signs, currency and "about" may come before the number: "Dec 4" or "Version 3" never roll. */
const PREFIX_OK = /^[\s+\-−–$€£≈~]*$/;

/**
 * Finds the number in a formatted figure such as "$12,345", "+3.2%" or
 * "18% a year". Returns null for text that should never roll: no number,
 * words before the number, or a bare year like "2031".
 */
export function parseFigure(text: string): Figure | null {
  const m = NUMBER.exec(text);
  if (!m) return null;
  const [, prefix = "", whole = "", frac, suffix = ""] = m;
  if (!PREFIX_OK.test(prefix)) return null;
  const grouped = whole.includes(",");
  const value = Number(`${whole.replace(/,/g, "")}${frac ? `.${frac}` : ""}`);
  if (!Number.isFinite(value)) return null;
  const decimals = frac?.length ?? 0;
  const looksLikeYear =
    !grouped &&
    !decimals &&
    value >= 1900 &&
    value <= 2100 &&
    !prefix.includes("$") &&
    !/^\s*%/.test(suffix);
  if (looksLikeYear) return null;
  return { prefix, value, decimals, grouped, suffix };
}

/** Draws a figure at another value, in exactly the original's format. */
export function formatFigure(f: Figure, value: number): string {
  const n = Math.abs(value).toLocaleString("en-US", {
    minimumFractionDigits: f.decimals,
    maximumFractionDigits: f.decimals,
    useGrouping: f.grouped,
  });
  return `${f.prefix}${n}${f.suffix}`;
}

/** Ease-out-quint, the same curve as the mark's entrances (motion.ts `enter`). */
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 5);

/* ---------- Beating the market ---------- */

export interface MarketBeat {
  strategy: number;
  benchmark: number;
  /** Percentage points ahead. */
  margin: number;
}

/**
 * Did the strategy end its test (out-of-sample) period ahead of simply holding
 * the benchmark? Only the test period counts: beating the market on the years
 * the rules were tuned on proves nothing. Needs at least one trade, so "stayed
 * in cash through a falling market" doesn't throw a party.
 */
export function marketBeat(
  strategy: { totalReturn: number | null; tradeCount: number | null } | null | undefined,
  benchmark: { totalReturn: number | null } | null | undefined,
): MarketBeat | null {
  const s = strategy?.totalReturn;
  const b = benchmark?.totalReturn;
  if (s == null || b == null || !Number.isFinite(s) || !Number.isFinite(b)) return null;
  if (!strategy?.tradeCount) return null;
  if (s <= b || s <= 0) return null;
  return { strategy: s, benchmark: b, margin: s - b };
}

/* ---------- Milestones ---------- */

export interface Milestone {
  /** Stable id, for remembering that it has been celebrated. */
  id: string;
  /** Short words for the badge, e.g. "Up 25%". */
  label: string;
  /** One plain sentence about it. */
  detail: string;
}

const POT_STEPS = [1, 0.5, 0.25, 0.1];
/** About three months of trading days: before that, being ahead of SPY is mostly luck. */
export const POT_MIN_DAYS_AHEAD = 63;

/**
 * The best milestone a play-money pot has reached: up 10%, 25%, 50% or 100%
 * since the start, or (after three months) ahead of the same money in SPY.
 */
export function potMilestone(p: {
  totalReturn: number;
  benchmarkReturn: number;
  days: number;
}): Milestone | null {
  const step = POT_STEPS.find((s) => p.totalReturn >= s);
  if (step != null) {
    const n = Math.round(step * 100);
    return {
      id: `up-${n}`,
      label: n === 100 ? "Doubled" : `Up ${n}%`,
      detail:
        n === 100
          ? "This pot has doubled its pretend money."
          : `This pot is up ${n}% or more since it started.`,
    };
  }
  if (p.days >= POT_MIN_DAYS_AHEAD && p.totalReturn > 0 && p.totalReturn > p.benchmarkReturn) {
    return {
      id: "ahead-3m",
      label: "Ahead of SPY",
      detail: "Three months in and still ahead of the same money in SPY.",
    };
  }
  return null;
}

const GOAL_STEPS = [1, 0.75, 0.5, 0.25];

/**
 * How far what you own has come from the goal's starting amount toward its
 * target, and the last quarter-mark passed (25%, 50%, 75%, reached).
 */
export function goalProgress(
  worth: number,
  goal: { start: number; target: number },
): { share: number; milestone: Milestone | null } {
  const span = goal.target - goal.start;
  const share = span > 0 ? Math.min(1, Math.max(0, (worth - goal.start) / span)) : 0;
  const step = GOAL_STEPS.find((s) => share >= s - 1e-9 && share > 0);
  if (step == null) return { share, milestone: null };
  const n = Math.round(step * 100);
  return {
    share,
    milestone:
      n === 100
        ? { id: "goal-100", label: "Goal reached", detail: "What you own has reached your goal." }
        : {
            id: `goal-${n}`,
            label: `${n}% of the way`,
            detail: `What you own has come ${n}% of the way from your start to your goal.`,
          },
  };
}
