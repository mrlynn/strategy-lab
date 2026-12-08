import type { AdjustedSeries } from "./types";

/**
 * "Buy what they bought": replays members of Congress' disclosed trades as if
 * you had copied each one. Prices are dividend-adjusted closes and opens, so
 * returns include dividends.
 *
 * Honest by construction:
 * - With `when: "disclosed"` (the default) an order is placed the day the
 *   report became public and filled at the next trading day's open. That is
 *   the earliest anyone outside could have acted.
 * - `when: "traded"` fills at the open after the day they actually traded.
 *   Nobody could have done that, because the trade was secret until the report.
 *   It is only there to show how much of their result the delay costs you.
 * - A sale is copied only for shares bought by copying that same person;
 *   a sale of something they bought before the start is ignored.
 * - "partial-sell" sells half of what you hold from that person.
 */

export interface CopyTradeInput {
  symbol?: string;
  memberKey: string;
  memberName?: string;
  type: string;
  tradeDate: string;
  disclosedDate: string;
}

export interface CopyRoundTrip {
  symbol: string;
  memberKey: string;
  entryDate: string;
  entryPrice: number;
  exitDate: string;
  exitPrice: number;
  shares: number;
  pnl: number;
  pnlPct: number;
}

export interface CopyPosition {
  symbol: string;
  shares: number;
  cost: number;
  value: number;
  lastPrice: number;
  firstBought: string;
  members: string[];
}

export interface CopyOrder {
  symbol: string;
  side: "buy" | "sell";
  memberKey: string;
  /** The day the trade (or report) happened; it fills at the next open. */
  signalDate: string;
}

export interface CopyResult {
  when: "disclosed" | "traded";
  start: string;
  end: string;
  capital: number;
  /**
   * `benchmark`: all the money in the benchmark from the first day.
   * `matched`: the same dollars, on the same days, in the benchmark instead of
   * the stock: the fairest "was copying them worth it?" comparison.
   */
  curve: { date: string; equity: number; benchmark: number; matched: number }[];
  value: number;
  cash: number;
  benchmarkValue: number;
  matchedValue: number;
  totalReturn: number;
  benchmarkReturn: number;
  matchedReturn: number;
  maxDrawdown: number;
  benchmarkMaxDrawdown: number;
  costsPaid: number;
  buysCopied: number;
  sellsCopied: number;
  roundTrips: CopyRoundTrip[];
  positions: CopyPosition[];
  /** Orders waiting for the next open after the last stored day. */
  pending: CopyOrder[];
  /** Plain-English notes on what was skipped and why. */
  notes: string[];
}

export interface CopyOptions {
  trades: readonly CopyTradeInput[];
  /** Adjusted prices per symbol. Symbols missing here are skipped with a note. */
  series: ReadonlyMap<string, AdjustedSeries>;
  /** The benchmark (normally SPY). Its dates are the trading calendar. */
  benchmark: AdjustedSeries;
  start: string;
  end?: string;
  capital: number;
  perBuy: number;
  slippageBps?: number;
  when?: "disclosed" | "traded";
}

const SELL_TYPES = new Set(["sell", "partial-sell"]);

function maxDrawdown(xs: readonly number[]): number {
  let peak = -Infinity;
  let worst = 0;
  for (const x of xs) {
    peak = Math.max(peak, x);
    if (peak > 0) worst = Math.min(worst, x / peak - 1);
  }
  return worst;
}

interface Lot {
  shares: number;
  cost: number;
  entryDate: string;
  /** Benchmark shares bought with the same dollars on the same day. */
  twin: number;
}

export function simulateCopyTrades(opts: CopyOptions): CopyResult {
  const when = opts.when ?? "disclosed";
  const slip = (opts.slippageBps ?? 5) / 10_000;
  const bench = opts.benchmark;
  const end = opts.end ?? bench.dates.at(-1) ?? opts.start;
  const days = bench.dates.filter((d) => d >= opts.start && d <= end);
  const notes: string[] = [];
  const noteOnce = new Set<string>();
  const note = (key: string, text: string) => {
    if (noteOnce.has(key)) return;
    noteOnce.add(key);
    notes.push(text);
  };

  // Index each series by date once.
  const idx = new Map<string, Map<string, number>>();
  const indexOf = (s: AdjustedSeries) => {
    let m = idx.get(s.symbol);
    if (!m) {
      m = new Map(s.dates.map((d, i) => [d, i]));
      idx.set(s.symbol, m);
    }
    return m;
  };

  // Each order fills on the first trading day after its signal date.
  const ordersByDay = new Map<string, CopyOrder[]>();
  const pending: CopyOrder[] = [];
  const sorted = [...opts.trades].sort((a, b) => {
    const da = when === "disclosed" ? a.disclosedDate : a.tradeDate;
    const db = when === "disclosed" ? b.disclosedDate : b.tradeDate;
    return da < db ? -1 : da > db ? 1 : 0;
  });
  for (const t of sorted) {
    const side = t.type === "buy" ? "buy" : SELL_TYPES.has(t.type) ? "sell" : null;
    if (!side) continue;
    if (!t.symbol) {
      if (side === "buy")
        note(
          `nosym`,
          "Trades with no stock ticker (bonds, private funds and the like) are skipped.",
        );
      continue;
    }
    const signalDate = when === "disclosed" ? t.disclosedDate : t.tradeDate;
    // Only reports made on or after the start count; they fill from the next trading day.
    if (signalDate < opts.start) continue;
    if (!opts.series.has(t.symbol)) {
      if (side === "buy")
        note(`noprice:${t.symbol}`, `${t.symbol}: no stored prices, so its trades are skipped.`);
      continue;
    }
    const order: CopyOrder = { symbol: t.symbol, side, memberKey: t.memberKey, signalDate };
    const fillDay = days.find((d) => d > signalDate);
    if (!fillDay) {
      if (signalDate <= end) pending.push(order);
      continue;
    }
    const list = ordersByDay.get(fillDay) ?? [];
    list.push({ ...order, ...(t.type === "partial-sell" ? { partial: true } : {}) } as CopyOrder);
    ordersByDay.set(fillDay, list);
  }

  let cash = opts.capital;
  let matchedCash = opts.capital;
  const benchIdx = indexOf(bench);
  let costs = 0;
  let buys = 0;
  let sells = 0;
  // symbol -> memberKey -> lot
  const book = new Map<string, Map<string, Lot>>();
  const lastPrice = new Map<string, number>();
  const roundTrips: CopyRoundTrip[] = [];
  const curve: CopyResult["curve"] = [];

  const firstOpen = days.length ? bench.adj.o[indexOf(bench).get(days[0]!)!]! : 0;
  const benchShares = firstOpen > 0 ? opts.capital / (firstOpen * (1 + slip)) : 0;

  for (const day of days) {
    const orders = ordersByDay.get(day) ?? [];
    // Sells first, so their cash can pay for the same morning's buys.
    for (const o of orders.filter((x) => x.side === "sell")) {
      const s = opts.series.get(o.symbol)!;
      const i = indexOf(s).get(day);
      const lot = book.get(o.symbol)?.get(o.memberKey);
      if (!lot || lot.shares <= 0) continue;
      if (i == null) {
        note(`gap:${o.symbol}:${day}`, `${o.symbol}: no price on ${day}, so a copied sale waited.`);
        continue;
      }
      const partial = (o as CopyOrder & { partial?: boolean }).partial;
      const shares = partial ? lot.shares / 2 : lot.shares;
      const twin = partial ? lot.twin / 2 : lot.twin;
      matchedCash += twin * bench.adj.o[benchIdx.get(day)!]! * (1 - slip);
      lot.twin -= twin;
      const price = s.adj.o[i]! * (1 - slip);
      const proceeds = shares * price;
      costs += shares * s.adj.o[i]! * slip;
      const costPart = lot.cost * (shares / lot.shares);
      cash += proceeds;
      roundTrips.push({
        symbol: o.symbol,
        memberKey: o.memberKey,
        entryDate: lot.entryDate,
        entryPrice: costPart / shares,
        exitDate: day,
        exitPrice: price,
        shares,
        pnl: proceeds - costPart,
        pnlPct: proceeds / costPart - 1,
      });
      lot.shares -= shares;
      lot.cost -= costPart;
      if (lot.shares <= 1e-9) book.get(o.symbol)!.delete(o.memberKey);
      sells++;
    }
    for (const o of orders.filter((x) => x.side === "buy")) {
      const s = opts.series.get(o.symbol)!;
      const i = indexOf(s).get(day);
      if (i == null) {
        note(
          `gap:${o.symbol}:${day}`,
          `${o.symbol}: no price on ${day}, so a copied purchase was skipped.`,
        );
        continue;
      }
      const amount = Math.min(opts.perBuy, cash);
      if (amount < 1) {
        note(
          `cash:${day}`,
          `Ran out of play money on ${day}; later purchases were skipped until a sale freed some up.`,
        );
        continue;
      }
      const price = s.adj.o[i]! * (1 + slip);
      const shares = amount / price;
      costs += shares * s.adj.o[i]! * slip;
      cash -= amount;
      const twin = amount / (bench.adj.o[benchIdx.get(day)!]! * (1 + slip));
      matchedCash -= amount;
      let byMember = book.get(o.symbol);
      if (!byMember) book.set(o.symbol, (byMember = new Map()));
      const lot = byMember.get(o.memberKey);
      if (lot) {
        lot.shares += shares;
        lot.cost += amount;
        lot.twin += twin;
      } else byMember.set(o.memberKey, { shares, cost: amount, entryDate: day, twin });
      buys++;
    }
    // Mark to the close.
    let held = 0;
    let twins = 0;
    for (const [symbol, byMember] of book) {
      const s = opts.series.get(symbol)!;
      const i = indexOf(s).get(day);
      if (i != null) lastPrice.set(symbol, s.adj.c[i]!);
      const px = lastPrice.get(symbol) ?? 0;
      for (const lot of byMember.values()) {
        held += lot.shares * px;
        twins += lot.twin;
      }
    }
    const bc = bench.adj.c[benchIdx.get(day)!]!;
    curve.push({
      date: day,
      equity: cash + held,
      benchmark: benchShares * bc,
      matched: matchedCash + twins * bc,
    });
  }

  const positions: CopyPosition[] = [];
  for (const [symbol, byMember] of book) {
    const lots = [...byMember.entries()].filter(([, l]) => l.shares > 1e-9);
    if (!lots.length) continue;
    const shares = lots.reduce((a, [, l]) => a + l.shares, 0);
    const cost = lots.reduce((a, [, l]) => a + l.cost, 0);
    const px = lastPrice.get(symbol) ?? 0;
    positions.push({
      symbol,
      shares,
      cost,
      value: shares * px,
      lastPrice: px,
      firstBought: lots.map(([, l]) => l.entryDate).sort()[0]!,
      members: lots.map(([k]) => k),
    });
  }
  positions.sort((a, b) => b.value - a.value);
  roundTrips.sort((a, b) => (a.exitDate < b.exitDate ? 1 : -1));

  const last = curve.at(-1);
  const value = last?.equity ?? opts.capital;
  const benchmarkValue = last?.benchmark ?? opts.capital;
  const matchedValue = last?.matched ?? opts.capital;
  return {
    when,
    start: days[0] ?? opts.start,
    end: last?.date ?? end,
    capital: opts.capital,
    curve,
    value,
    cash,
    benchmarkValue,
    matchedValue,
    totalReturn: value / opts.capital - 1,
    benchmarkReturn: benchmarkValue / opts.capital - 1,
    matchedReturn: matchedValue / opts.capital - 1,
    maxDrawdown: maxDrawdown([opts.capital, ...curve.map((c) => c.equity)]),
    benchmarkMaxDrawdown: maxDrawdown([opts.capital, ...curve.map((c) => c.benchmark)]),
    costsPaid: costs,
    buysCopied: buys,
    sellsCopied: sells,
    roundTrips,
    positions,
    pending,
    notes,
  };
}

export interface SingleTradeWhatIf {
  symbol: string;
  amount: number;
  /** Bought at the open after the report was public. */
  fromDisclosure: { date: string; price: number; value: number; change: number } | null;
  /** Bought at the open after their trade (impossible for outsiders, shown for contrast). */
  fromTrade: { date: string; price: number; value: number; change: number } | null;
  /** Last stored close used for "today". */
  asOf: string | null;
}

/** "If I'd put $X into this one disclosed purchase": now vs their trade date. */
export function singleTradeWhatIf(
  series: AdjustedSeries | undefined,
  trade: { symbol: string; tradeDate: string; disclosedDate: string },
  amount: number,
): SingleTradeWhatIf {
  const out: SingleTradeWhatIf = {
    symbol: trade.symbol,
    amount,
    fromDisclosure: null,
    fromTrade: null,
    asOf: null,
  };
  if (!series || !series.dates.length) return out;
  const lastI = series.dates.length - 1;
  const lastClose = series.adj.c[lastI]!;
  out.asOf = series.dates[lastI]!;
  const leg = (after: string) => {
    const i = series.dates.findIndex((d) => d > after);
    if (i < 0) return null;
    const price = series.adj.o[i]!;
    const value = (amount / price) * lastClose;
    return { date: series.dates[i]!, price, value, change: value / amount - 1 };
  };
  out.fromDisclosure = leg(trade.disclosedDate);
  out.fromTrade = leg(trade.tradeDate);
  return out;
}

/** One day's prices as they were quoted then (not adjusted for later splits). */
export interface DayPrice {
  date: string;
  close: number;
  low: number;
  high: number;
}

/**
 * Estimated prices around a reported trade. Reports give a dollar range and a
 * date, never a price, so these come from the stored daily bars: the day they
 * traded, the day the report went public, and the latest close.
 */
export interface TradePrices {
  /** The trading day on or just before their trade date. */
  traded: DayPrice | null;
  /** True when `traded` is the trade date itself (not a weekend or holiday before it). */
  tradedExact: boolean;
  /** The trading day on or just before the report went public. */
  reported: DayPrice | null;
  latest: DayPrice | null;
  /** Price change from the trade-day close to the latest close, dividends included. */
  sinceTrade: number | null;
  /** Same, from the report-day close. */
  sinceReport: number | null;
  /** The stock split after the trade, so then-and-now prices aren't directly comparable. */
  splitSince: boolean;
  /** Rough share count: the reported dollar range divided by the trade-day close. */
  shares: { low: number; high: number | null; mid: number | null } | null;
}

export function tradePrices(
  series: AdjustedSeries | undefined,
  trade: { tradeDate: string; disclosedDate: string; amountMin: number; amountMax: number | null },
): TradePrices {
  const out: TradePrices = {
    traded: null,
    tradedExact: false,
    reported: null,
    latest: null,
    sinceTrade: null,
    sinceReport: null,
    splitSince: false,
    shares: null,
  };
  if (!series || !series.dates.length) return out;
  const { dates, raw, adj } = series;
  /** Index of the last bar on or before `date`, or -1. */
  const onOrBefore = (date: string) => {
    let lo = 0;
    let hi = dates.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (dates[mid]! <= date) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  };
  const day = (i: number): DayPrice => ({
    date: dates[i]!,
    close: raw.c[i]!,
    low: raw.l[i]!,
    high: raw.h[i]!,
  });
  const last = dates.length - 1;
  out.latest = day(last);
  const t = onOrBefore(trade.tradeDate);
  // A bar from more than a week before the trade says little about its price.
  const near = (i: number, date: string) =>
    i >= 0 && Date.parse(date) - Date.parse(dates[i]!) <= 7 * 86_400_000;
  if (near(t, trade.tradeDate)) {
    out.traded = day(t);
    out.tradedExact = dates[t] === trade.tradeDate;
    out.sinceTrade = adj.c[last]! / adj.c[t]! - 1;
    out.splitSince = [...series.actionsByDate.entries()].some(
      ([d, list]) => d > dates[t]! && list.some((a) => a.type === "split"),
    );
    const c = raw.c[t]!;
    if (c > 0)
      out.shares = {
        low: trade.amountMin / c,
        high: trade.amountMax == null ? null : trade.amountMax / c,
        mid: trade.amountMax == null ? null : (trade.amountMin + trade.amountMax) / 2 / c,
      };
  }
  const r = onOrBefore(trade.disclosedDate);
  if (near(r, trade.disclosedDate)) {
    out.reported = day(r);
    out.sinceReport = adj.c[last]! / adj.c[r]! - 1;
  }
  return out;
}
