import "server-only";
import type { AdjustedSeries } from "@strategy-lab/engine";
import type { ChartData } from "./chart-types";
import { alignCloses, round2 } from "./prices";

const r4 = (v: number) => Math.round(v * 10_000) / 10_000;

/**
 * Bars for the trading chart: raw prices with only splits taken out, like a
 * broker's chart, plus the extra dividend factor so the client can switch to
 * fully adjusted prices (what rules and returns use).
 */
export function buildChartData(series: AdjustedSeries, spy: AdjustedSeries | undefined): ChartData {
  const n = series.dates.length;
  const splits = [...series.actionsByDate.values()]
    .flat()
    .filter((a) => a.type === "split" && a.ratio && a.ratio > 0)
    .sort((a, b) => (a.exDate < b.exDate ? -1 : 1));
  // Same walk as the engine's adjustBars, splits only: a split with ex-date
  // after bar i-1 and on or before bar i scales every bar before i.
  const split = new Array<number>(n).fill(1);
  let f = 1;
  let k = splits.length - 1;
  for (let i = n - 1; i >= 0; i--) {
    split[i] = f;
    if (i === 0) break;
    while (k >= 0 && splits[k]!.exDate > series.dates[i]!) k--;
    while (k >= 0 && splits[k]!.exDate > series.dates[i - 1]!) {
      f /= splits[k]!.ratio!;
      k--;
    }
  }
  const { raw } = series;
  return {
    symbol: series.symbol,
    dates: series.dates,
    o: raw.o.map((v, i) => round2(v * split[i]!)),
    h: raw.h.map((v, i) => round2(v * split[i]!)),
    l: raw.l.map((v, i) => round2(v * split[i]!)),
    c: raw.c.map((v, i) => round2(v * split[i]!)),
    v: raw.v.map((v, i) => Math.round(v / split[i]!)),
    divFactor: series.factor.map((tf, i) => r4(tf / split[i]!)),
    spy: spy ? alignCloses(spy, series.dates) : series.dates.map(() => null),
  };
}
