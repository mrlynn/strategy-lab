import type { AdjustedSeries, CorporateAction, RawBar } from "./types";

/**
 * Back-adjusts raw daily bars for splits and cash dividends, the standard way:
 * the most recent bar keeps its real price and earlier bars are scaled.
 *
 * - Split with ratio r on ex-date D: prices before D are divided by r and
 *   volumes before D are multiplied by r.
 * - Cash dividend of A on ex-date D: prices before D are multiplied by
 *   (1 - A / close of the day before D). That makes the dividend count as
 *   return, the way buy-and-hold with reinvested dividends would.
 *
 * Only the actions passed in are applied, so the caller decides which ones
 * were known at the run's data snapshot.
 */
export function adjustBars(
  symbol: string,
  bars: readonly RawBar[],
  actions: readonly CorporateAction[],
): AdjustedSeries {
  for (let i = 1; i < bars.length; i++) {
    if (bars[i]!.date <= bars[i - 1]!.date) {
      throw new Error(
        `${symbol}: bars must be sorted by date with no duplicates (${bars[i]!.date})`,
      );
    }
  }
  const n = bars.length;
  const mine = actions
    .filter((a) => a.symbol === symbol)
    .sort((a, b) => (a.exDate < b.exDate ? -1 : 1));
  const actionsByDate = new Map<string, CorporateAction[]>();
  for (const a of mine) {
    const list = actionsByDate.get(a.exDate) ?? [];
    list.push(a);
    actionsByDate.set(a.exDate, list);
  }

  const factor = new Array<number>(n).fill(1);
  const volFactor = new Array<number>(n).fill(1);
  let f = 1;
  let vf = 1;
  let k = mine.length - 1;
  for (let i = n - 1; i >= 0; i--) {
    factor[i] = f;
    volFactor[i] = vf;
    if (i === 0) break;
    const prevDate = bars[i - 1]!.date;
    const thisDate = bars[i]!.date;
    // Actions dated after the last bar don't change any bar's relative scale.
    while (k >= 0 && mine[k]!.exDate > thisDate) k--;
    while (k >= 0 && mine[k]!.exDate > prevDate) {
      const a = mine[k]!;
      if (a.type === "split") {
        if (!(a.ratio! > 0)) throw new Error(`${symbol}: split on ${a.exDate} has no valid ratio`);
        f /= a.ratio!;
        vf *= a.ratio!;
      } else {
        const prevClose = bars[i - 1]!.c;
        const amt = a.amount ?? 0;
        if (amt > 0 && amt < prevClose) f *= 1 - amt / prevClose;
      }
      k--;
    }
  }

  const pick = (key: "o" | "h" | "l" | "c" | "v") => bars.map((b) => b[key]);
  const raw = { o: pick("o"), h: pick("h"), l: pick("l"), c: pick("c"), v: pick("v") };
  return {
    symbol,
    dates: bars.map((b) => b.date),
    raw,
    adj: {
      o: raw.o.map((x, i) => x * factor[i]!),
      h: raw.h.map((x, i) => x * factor[i]!),
      l: raw.l.map((x, i) => x * factor[i]!),
      c: raw.c.map((x, i) => x * factor[i]!),
      v: raw.v.map((x, i) => x * volFactor[i]!),
    },
    factor,
    actionsByDate,
  };
}
