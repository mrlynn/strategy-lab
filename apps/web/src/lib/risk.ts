/**
 * Pure risk helpers for the research pages. Safe in client components.
 * Inputs are total-return closes (dividends reinvested) aligned to one date list;
 * nulls mark days without a price.
 */

/** How far below its running high each day closed: 0 at a new high, -0.2 when 20% below. */
export function underwater(closes: readonly (number | null)[], from = 0): (number | null)[] {
  let peak = -Infinity;
  const out: (number | null)[] = [];
  for (let i = from; i < closes.length; i++) {
    const v = closes[i];
    if (v == null) {
      out.push(null);
      continue;
    }
    if (v > peak) peak = v;
    out.push(v / peak - 1);
  }
  return out;
}

/** Daily changes, null where either day has no price. Index i is the move into day i. */
export function dailyMoves(closes: readonly (number | null)[]): (number | null)[] {
  return closes.map((v, i) => {
    const p = i > 0 ? closes[i - 1] : null;
    return v != null && p != null && p > 0 ? v / p - 1 : null;
  });
}

function stdev(xs: readonly number[]): number {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/** Yearly volatility from daily moves: standard deviation × √252. Null if under 20 days. */
export function annualVol(moves: readonly (number | null)[]): number | null {
  const xs = moves.filter((v): v is number => v != null);
  return xs.length < 20 ? null : stdev(xs) * Math.sqrt(252);
}

/** Volatility over the trailing `window` days, for every day. */
export function rollingVol(moves: readonly (number | null)[], window = 63): (number | null)[] {
  return moves.map((_, i) =>
    i + 1 < window ? null : annualVol(moves.slice(i + 1 - window, i + 1)),
  );
}

/** Correlation (-1 to 1) and beta of a against b, using days both moved. */
export function relation(
  a: readonly (number | null)[],
  b: readonly (number | null)[],
): { correlation: number | null; beta: number | null; days: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] == null || b[i] == null) continue;
    ys.push(a[i]!);
    xs.push(b[i]!);
  }
  if (xs.length < 20) return { correlation: null, beta: null, days: xs.length };
  const mx = xs.reduce((s, v) => s + v, 0) / xs.length;
  const my = ys.reduce((s, v) => s + v, 0) / ys.length;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let k = 0; k < xs.length; k++) {
    cov += (xs[k]! - mx) * (ys[k]! - my);
    vx += (xs[k]! - mx) ** 2;
    vy += (ys[k]! - my) ** 2;
  }
  return {
    correlation: vx && vy ? cov / Math.sqrt(vx * vy) : null,
    beta: vx ? cov / vx : null,
    days: xs.length,
  };
}

/** The `n` biggest one-day falls, worst first. */
export function worstDays(
  dates: readonly string[],
  moves: readonly (number | null)[],
  n = 10,
): { date: string; move: number }[] {
  return moves
    .map((m, i) => ({ date: dates[i]!, move: m }))
    .filter((x): x is { date: string; move: number } => x.move != null && x.move < 0)
    .sort((a, b) => a.move - b.move)
    .slice(0, n);
}

/** Share of days that moved more than `size` either way. */
export function bigMoveShare(moves: readonly (number | null)[], size: number): number | null {
  const xs = moves.filter((v): v is number => v != null);
  return xs.length ? xs.filter((v) => Math.abs(v) >= size).length / xs.length : null;
}
