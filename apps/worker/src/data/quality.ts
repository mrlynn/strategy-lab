import type { CorporateAction, RawBar } from "@strategy-lab/engine";

/**
 * Data checks on ingest (D4). They flag, they don't fix: a warning means
 * "look at this before trusting a backtest on it".
 */
export function qualityWarnings(
  symbol: string,
  bars: readonly RawBar[],
  actions: readonly CorporateAction[],
): string[] {
  const out: string[] = [];
  const splitDates = new Set(
    actions.filter((a) => a.symbol === symbol && a.type === "split").map((a) => a.exDate),
  );
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    if (b.v === 0) out.push(`${symbol} ${b.date}: zero volume (no trades recorded that day).`);
    if (!(b.l <= Math.min(b.o, b.c) && b.h >= Math.max(b.o, b.c)) || b.l <= 0)
      out.push(
        `${symbol} ${b.date}: prices don't add up (low ${b.l}, high ${b.h}, open ${b.o}, close ${b.c}).`,
      );
    const top = Math.max(b.o, b.c);
    const bottom = Math.min(b.o, b.c);
    if (b.h / top - 1 > 0.03 || 1 - b.l / bottom > 0.03)
      out.push(
        `${symbol} ${b.date}: the day's ${b.h / top - 1 > 0.03 ? `high (${b.h})` : `low (${b.l})`} is more than 3% away from both the open and close. Possibly a bad tick from the data feed. Rules using high/low would see it.`,
      );
    if (i === 0) continue;
    const prev = bars[i - 1]!;
    const gapDays = (Date.parse(b.date) - Date.parse(prev.date)) / 86_400_000;
    if (gapDays > 5)
      out.push(`${symbol}: no bars between ${prev.date} and ${b.date} (${gapDays} calendar days).`);
    const move = b.o / prev.c - 1;
    if (Math.abs(move) > 0.2 && !splitDates.has(b.date))
      out.push(
        `${symbol} ${b.date}: opened ${(move * 100).toFixed(1)}% away from the previous close with no split on record.`,
      );
  }
  return out;
}
