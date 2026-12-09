import type { EquityPoint } from "@strategy-lab/shared";
import type { NewDataset } from "./sheet";

/**
 * Chart data for answers, built from the same numbers as the facts. Pure, so
 * they're easy to test. Long series are thinned so a chart stays light.
 */

const MAX_POINTS = 400;

/** Every k-th index (always keeping the last), so at most `max` points remain. */
export function thinIndexes(n: number, max = MAX_POINTS): number[] {
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const step = Math.ceil(n / max);
  const out: number[] = [];
  for (let i = 0; i < n; i += step) out.push(i);
  if (out[out.length - 1] !== n - 1) out.push(n - 1);
  return out;
}

const round = (v: number | null | undefined, digits = 4) =>
  v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** digits) / 10 ** digits;

export function thinLines(
  x: readonly string[],
  series: { label: string; values: readonly (number | null)[]; muted?: boolean }[],
  digits = 4,
) {
  const idx = thinIndexes(x.length);
  return {
    x: idx.map((i) => x[i]!),
    series: series.map((s) => ({
      label: s.label,
      values: idx.map((i) => round(s.values[i], digits)),
      ...(s.muted ? { muted: true } : {}),
    })),
  };
}

/** Price with its 50- and 200-day averages over the last `days` trading days. */
export function priceChart(
  symbol: string,
  dates: readonly string[],
  closes: readonly number[],
  sma50: readonly (number | null)[],
  sma200: readonly (number | null)[],
  days = 756,
): NewDataset {
  const from = Math.max(0, dates.length - days);
  const cut = <T>(a: readonly T[]) => a.slice(from);
  return {
    kind: "lines",
    title: `${symbol}'s price with its 50-day and 200-day averages`,
    note: "Adjusted for splits and dividends. The averages smooth out the daily noise; price above a rising 200-day average is the usual sign of an uptrend.",
    unit: "money",
    ...thinLines(
      cut(dates),
      [
        { label: symbol, values: cut(closes) },
        { label: "50-day average", values: cut(sma50), muted: true },
        { label: "200-day average", values: cut(sma200), muted: true },
      ],
      2,
    ),
  };
}

/** Several series rebased to 0% on the first shared date. */
export function compareChart(
  title: string,
  dates: readonly string[],
  series: { label: string; values: readonly (number | null)[]; muted?: boolean }[],
): NewDataset {
  const rebased = series.map((s) => {
    const first = s.values.find((v) => v != null);
    return {
      ...s,
      values: s.values.map((v) => (v == null || first == null ? null : v / first - 1)),
    };
  });
  return {
    kind: "lines",
    title,
    note: "Change since the start, dividends counted as reinvested.",
    unit: "percent",
    baseline: 0,
    ...thinLines(dates, rebased),
  };
}

/** How far below its running high the price was each day (0 at a new high). */
export function underwaterValues(closes: readonly number[]): number[] {
  let peak = -Infinity;
  return closes.map((c) => {
    peak = Math.max(peak, c);
    return c / peak - 1;
  });
}

export function drawdownChart(
  symbol: string,
  dates: readonly string[],
  closes: readonly number[],
): NewDataset {
  return {
    kind: "lines",
    title: `${symbol}: how far below its high it was, since ${dates[0]}`,
    note: "0% means a new high. The deeper the dip, the bigger the fall from the best price before it.",
    unit: "percent",
    area: true,
    baseline: 0,
    ...thinLines(dates, [{ label: "Below its high", values: underwaterValues(closes) }]),
  };
}

/** A strategy's account value against just holding the benchmark. */
export function equityChart(
  title: string,
  equity: readonly Pick<EquityPoint, "date" | "equity" | "benchmark">[],
  benchmark: string,
  outOfSampleStart?: string,
): NewDataset {
  return {
    kind: "lines",
    title,
    note: outOfSampleStart
      ? "Right of the dashed line is the later test period the rules weren't tuned on: the honest check."
      : undefined,
    unit: "money",
    ...(outOfSampleStart ? { shadeFrom: outOfSampleStart, shadeLabel: "Later test period" } : {}),
    ...thinLines(
      equity.map((p) => p.date),
      [
        { label: "Strategy", values: equity.map((p) => p.equity) },
        { label: `Just holding ${benchmark}`, values: equity.map((p) => p.benchmark), muted: true },
      ],
      0,
    ),
  } as NewDataset;
}

/** Biggest slices first, the rest folded into "Other". */
export function donutSlices(
  items: { label: string; value: number }[],
  max = 8,
): { label: string; value: number }[] {
  const sorted = [...items].filter((i) => i.value > 0).sort((a, b) => b.value - a.value);
  if (sorted.length <= max) return sorted;
  const rest = sorted.slice(max - 1).reduce((s, i) => s + i.value, 0);
  return [...sorted.slice(0, max - 1), { label: "Other", value: rest }];
}
