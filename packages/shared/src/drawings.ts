/**
 * Lines you draw on a stock's chart: trend lines, price levels and
 * Fibonacci retracements. Saved per ticker. Prices are "as traded" (split
 * adjusted, no dividend adjustment), the chart's default view.
 */

export type DrawingKind = "trend" | "level" | "fib";

export interface DrawingPoint {
  /** Trading day, "YYYY-MM-DD". */
  date: string;
  price: number;
}

export interface ChartDrawing {
  id: string;
  kind: DrawingKind;
  /** One point for a level, two for a trend line or Fibonacci. */
  points: DrawingPoint[];
  /** Trend lines: keep going to the right past the second point. */
  extend?: boolean;
  /** Your own words, shown next to the line. */
  label?: string;
  color: string;
}

export const DRAWING_COLORS = ["#0A84FF", "#FF9F0A", "#BF5AF2", "#30D158", "#FF453A"] as const;

export const DRAWING_KINDS: Record<
  DrawingKind,
  { label: string; points: number; how: string; what: string }
> = {
  trend: {
    label: "Trend line",
    points: 2,
    how: "Click two points, usually two lows (or two highs) the price bounced off.",
    what: "A straight line through two turning points. If the price keeps bouncing off it, people watch it as the trend's floor (or ceiling). A close through it hints the trend may be over.",
  },
  level: {
    label: "Price level",
    points: 1,
    how: "Click once at the price you want to mark.",
    what: "A flat line at a price you care about: a past high or low, where you bought, or a price you're waiting for. Prices often stall near levels where they turned before.",
  },
  fib: {
    label: "Fibonacci",
    points: 2,
    how: "Click the start of a big move (a low), then its end (a high). Or high then low for a drop.",
    what: "Lines at 23.6%, 38.2%, 50%, 61.8% and 78.6% of a big move. After a rise, traders watch these for where a pullback might stop. They're a habit of the market, not a law: treat them as places to look, not predictions.",
  },
};

/** Fibonacci retracement levels, as fractions of the move. */
export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const;

/** Price of each retracement level for a move from `a` to `b`: 0% at b (the end), 100% at a (the start). */
export function fibPrices(a: number, b: number): { level: number; price: number }[] {
  return FIB_LEVELS.map((level) => ({ level, price: b - (b - a) * level }));
}

/**
 * Value of a straight line through (i1, p1) and (i2, p2) at bar index i.
 * On a log scale a straight line is straight in log prices, so it grows by a
 * steady percent instead of a steady dollar amount.
 */
export function lineValueAt(
  i1: number,
  p1: number,
  i2: number,
  p2: number,
  i: number,
  log = false,
): number {
  if (i1 === i2) return p2;
  const t = (i - i1) / (i2 - i1);
  if (log && p1 > 0 && p2 > 0) return Math.exp(Math.log(p1) + (Math.log(p2) - Math.log(p1)) * t);
  return p1 + (p2 - p1) * t;
}

const isDay = (d: unknown) =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

/** Check a drawing from the browser before saving it. Returns a cleaned copy or an error. */
export function checkDrawing(
  input: unknown,
): { ok: true; drawing: Omit<ChartDrawing, "id"> } | { ok: false; error: string } {
  if (!input || typeof input !== "object") return { ok: false, error: "Nothing to save." };
  const d = input as Partial<ChartDrawing>;
  const kind = d.kind;
  if (kind !== "trend" && kind !== "level" && kind !== "fib")
    return { ok: false, error: "Unknown drawing." };
  const need = DRAWING_KINDS[kind].points;
  if (!Array.isArray(d.points) || d.points.length !== need)
    return {
      ok: false,
      error: `A ${DRAWING_KINDS[kind].label.toLowerCase()} needs ${need} point(s).`,
    };
  const points: DrawingPoint[] = [];
  for (const p of d.points) {
    const price = Number(p?.price);
    if (!isDay(p?.date) || !(price > 0) || price > 1e7)
      return { ok: false, error: "A point is off the chart." };
    points.push({ date: p.date, price: Math.round(price * 10000) / 10000 });
  }
  if (need === 2 && points[0]!.date > points[1]!.date) points.reverse();
  const label = typeof d.label === "string" ? d.label.trim().slice(0, 60) : "";
  const color =
    typeof d.color === "string" && /^#[0-9a-fA-F]{6}$/.test(d.color) ? d.color : DRAWING_COLORS[0];
  return {
    ok: true,
    drawing: {
      kind,
      points,
      ...(kind === "trend" ? { extend: d.extend !== false } : {}),
      ...(label ? { label } : {}),
      color,
    },
  };
}

/** One line of plain words about a drawing, for the list under the chart. */
export function describeDrawing(d: ChartDrawing): string {
  const $ = (v: number) => `$${v.toFixed(2)}`;
  const [a, b] = d.points;
  if (d.kind === "level") return d.label ?? `Level at ${$(a!.price)}`;
  if (d.kind === "fib") return d.label ?? `Fibonacci ${$(a!.price)} → ${$(b!.price)}`;
  return d.label ?? `Trend line ${$(a!.price)} → ${$(b!.price)}`;
}
