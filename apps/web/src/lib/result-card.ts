/**
 * Geometry for the shareable result image: the equity curve squeezed into a
 * small chart, strategy and benchmark on one scale (both start at 1), and
 * where the test period begins. Pure, so it can be tested without rendering.
 */

export interface CurvePoint {
  date: string;
  equity: number;
  benchmark: number;
}

export interface Spark {
  strategy: string;
  benchmark: string;
  /** Strategy line closed down to the baseline, for a soft fill under it. */
  area: string;
  /** x of the first test-period day, or null when there is none. */
  splitX: number | null;
}

/** Keep at most `max` points, always including the first and last. */
export function downsample<T>(pts: T[], max: number): T[] {
  if (pts.length <= max) return pts;
  const out: T[] = [];
  const step = (pts.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(pts[Math.round(i * step)]!);
  return out;
}

export function sparkPaths(
  pts: CurvePoint[],
  width: number,
  height: number,
  splitDate?: string | null,
  max = 240,
): Spark | null {
  const usable = pts.filter((p) => p.equity > 0 && p.benchmark > 0);
  if (usable.length < 2) return null;
  const s0 = usable[0]!.equity;
  const b0 = usable[0]!.benchmark;
  const all = downsample(usable, max);
  const sv = all.map((p) => p.equity / s0);
  const bv = all.map((p) => p.benchmark / b0);
  const lo = Math.min(...sv, ...bv);
  const hi = Math.max(...sv, ...bv);
  const span = hi - lo || 1;
  const pad = 4;
  const x = (i: number) => (i / (all.length - 1)) * width;
  const y = (v: number) => pad + (1 - (v - lo) / span) * (height - pad * 2);
  const line = (vs: number[]) =>
    vs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const strategy = line(sv);
  let splitX: number | null = null;
  if (splitDate) {
    const k = all.findIndex((p) => p.date >= splitDate);
    if (k > 0) splitX = Number(x(k).toFixed(1));
  }
  return {
    strategy,
    benchmark: line(bv),
    area: `${strategy} L${width} ${height} L0 ${height} Z`,
    splitX,
  };
}
