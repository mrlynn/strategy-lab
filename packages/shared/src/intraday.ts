/**
 * Day-trading tools: minute candles and VWAP, live scanners, live alert
 * checks, a position-size calculator and a daily loss limit.
 *
 * Everything here is pure (no network, no clock unless passed in) so the
 * server, the worker and the browser share one tested version of the math.
 */
import { marketStatus, nyClock, nyTimeToMs, tradingDayOn, type TradingDay } from "./live-quotes";

// ---------------------------------------------------------------- candles

export type Timeframe = "1Min" | "5Min" | "15Min";

export const TIMEFRAMES: readonly {
  id: Timeframe;
  label: string;
  minutes: number;
  what: string;
}[] = [
  {
    id: "1Min",
    label: "1 min",
    minutes: 1,
    what: "One candle per minute. Very detailed and very noisy.",
  },
  {
    id: "5Min",
    label: "5 min",
    minutes: 5,
    what: "One candle per 5 minutes: the usual day-trading view.",
  },
  {
    id: "15Min",
    label: "15 min",
    minutes: 15,
    what: "One candle per 15 minutes: calmer, shows the shape of the day.",
  },
];

export function timeframeMinutes(tf: Timeframe): number {
  return TIMEFRAMES.find((t) => t.id === tf)?.minutes ?? 5;
}

export function isTimeframe(x: unknown): x is Timeframe {
  return x === "1Min" || x === "5Min" || x === "15Min";
}

/** One candle. `t` is the start of its minute(s), epoch ms. */
export interface IntradayBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** Start of the candle a moment falls in. New York's offset is whole hours, so UTC flooring works. */
export function bucketStart(t: number, minutes: number): number {
  const size = minutes * 60_000;
  return Math.floor(t / size) * size;
}

/** Merges 1-minute candles into bigger ones (5 or 15 minutes). Input must be sorted by time. */
export function aggregateBars(bars: readonly IntradayBar[], minutes: number): IntradayBar[] {
  if (minutes <= 1) return bars.slice();
  const out: IntradayBar[] = [];
  for (const b of bars) {
    const t = bucketStart(b.t, minutes);
    const last = out.at(-1);
    if (last && last.t === t) {
      last.h = Math.max(last.h, b.h);
      last.l = Math.min(last.l, b.l);
      last.c = b.c;
      last.v += b.v;
    } else out.push({ t, o: b.o, h: b.h, l: b.l, c: b.c, v: b.v });
  }
  return out;
}

/**
 * Folds one live trade into the candles: it moves the last candle's close (and
 * high or low), or opens a new candle when a new minute starts. Trades older
 * than the last candle are ignored. Volume isn't known per trade here, so it
 * only changes when the next refresh of real candles arrives.
 */
export function applyLiveTrade(
  bars: readonly IntradayBar[],
  trade: { price: number; time: number },
  minutes: number,
): IntradayBar[] {
  if (!(trade.price > 0)) return bars as IntradayBar[];
  const t = bucketStart(trade.time, minutes);
  const last = bars.at(-1);
  if (last && t < last.t) return bars as IntradayBar[];
  if (last && t === last.t) {
    if (last.c === trade.price && last.h >= trade.price && last.l <= trade.price)
      return bars as IntradayBar[];
    return [
      ...bars.slice(0, -1),
      {
        ...last,
        c: trade.price,
        h: Math.max(last.h, trade.price),
        l: Math.min(last.l, trade.price),
      },
    ];
  }
  const p = trade.price;
  return [...bars, { t, o: p, h: p, l: p, c: p, v: 0 }];
}

/** Whether a moment is inside the regular session (9:30 to the close) of its New York day. */
export function inRegularSession(
  t: number,
  calendar: readonly TradingDay[] | null = null,
): boolean {
  const c = nyClock(t);
  const day = tradingDayOn(c.date, calendar);
  if (!day) return false;
  return t >= nyTimeToMs(day.date, day.open) && t < nyTimeToMs(day.date, day.close);
}

/**
 * VWAP, the volume-weighted average price: the average price paid for every
 * share traded so far today. Starts fresh at each day's opening bell and only
 * counts the regular session, the way trading apps draw it. Bars outside the
 * session get null. Each bar counts at its "typical price", (high+low+close)/3.
 */
export function vwapLine(
  bars: readonly IntradayBar[],
  calendar: readonly TradingDay[] | null = null,
): (number | null)[] {
  let day = "";
  let pv = 0;
  let vol = 0;
  return bars.map((b) => {
    if (!inRegularSession(b.t, calendar)) return null;
    const d = nyClock(b.t).date;
    if (d !== day) {
      day = d;
      pv = 0;
      vol = 0;
    }
    if (b.v > 0) {
      pv += ((b.h + b.l + b.c) / 3) * b.v;
      vol += b.v;
    }
    return vol > 0 ? pv / vol : null;
  });
}

/** The regular session's open, high, low and volume for the latest day in the candles. */
export function sessionSummary(
  bars: readonly IntradayBar[],
  calendar: readonly TradingDay[] | null = null,
): { date: string; open: number; high: number; low: number; volume: number } | null {
  let out: { date: string; open: number; high: number; low: number; volume: number } | null = null;
  for (const b of bars) {
    if (!inRegularSession(b.t, calendar)) continue;
    const d = nyClock(b.t).date;
    if (!out || out.date !== d) out = { date: d, open: b.o, high: b.h, low: b.l, volume: 0 };
    out.high = Math.max(out.high, b.h);
    out.low = Math.min(out.low, b.l);
    out.volume += b.v;
  }
  return out;
}

// ---------------------------------------------------------------- scanners

/**
 * How much of a normal day's volume has usually traded by this point of the
 * session. Trading is heaviest at the open and the close (a "U" shape), so a
 * straight line would make every stock look busy in the morning. One value per
 * half hour of a 6.5-hour day, from typical US market volume curves.
 */
const VOLUME_CURVE = [0, 0.13, 0.21, 0.28, 0.34, 0.4, 0.45, 0.5, 0.55, 0.6, 0.66, 0.73, 0.83, 1];

/** Share of the regular session that has passed, 0 before the bell to 1 after the close. */
export function sessionFraction(nowMs: number, day: TradingDay): number {
  const open = nyTimeToMs(day.date, day.open);
  const close = nyTimeToMs(day.date, day.close);
  if (nowMs <= open) return 0;
  if (nowMs >= close) return 1;
  return (nowMs - open) / (close - open);
}

/** Share of a normal day's volume expected by this fraction of the session. */
export function expectedVolumeShare(fraction: number): number {
  if (fraction <= 0) return 0;
  if (fraction >= 1) return 1;
  const x = fraction * (VOLUME_CURVE.length - 1);
  const i = Math.floor(x);
  const a = VOLUME_CURVE[i]!;
  const b = VOLUME_CURVE[i + 1]!;
  return a + (b - a) * (x - i);
}

/**
 * Relative volume: today's volume against what normally trades by this time
 * of day. 1 is normal, 3 means three times busier than usual. Null in the
 * first few minutes, when the comparison means nothing yet.
 */
export function relativeVolume(
  volume: number,
  avgDailyVolume: number | null,
  fraction: number,
): number | null {
  if (!avgDailyVolume || avgDailyVolume <= 0 || fraction < 0.02) return null;
  const expected = avgDailyVolume * expectedVolumeShare(fraction);
  return expected > 0 ? volume / expected : null;
}

/** What the scanner knows about one stock right now. */
export interface ScanInput {
  symbol: string;
  name?: string;
  price: number;
  prevClose: number;
  /** Today's opening price (null before the bell). */
  open: number | null;
  dayHigh: number | null;
  dayLow: number | null;
  /** Shares traded today on the free feed's exchange (IEX). */
  volume: number;
  /** Average daily volume on the same feed over recent weeks, so the comparison is fair. */
  avgVolume: number | null;
  /** Highest price of the past year before today, as traded. */
  high52: number | null;
  low52: number | null;
  vwap: number | null;
}

export interface ScanRow extends ScanInput {
  changePct: number;
  /** How far the open jumped from yesterday's close. */
  gapPct: number | null;
  relVolume: number | null;
  /** Trading above last year's high today. */
  newHigh52: boolean;
  newLow52: boolean;
  /** Within 0.25% of today's high. */
  nearDayHigh: boolean;
  aboveVwap: boolean | null;
}

export function scanRow(input: ScanInput, fraction: number): ScanRow {
  const { price, prevClose, open } = input;
  const hi = Math.max(price, input.dayHigh ?? price);
  const lo = Math.min(price, input.dayLow ?? price);
  return {
    ...input,
    changePct: prevClose > 0 ? price / prevClose - 1 : 0,
    gapPct: open != null && open > 0 && prevClose > 0 ? open / prevClose - 1 : null,
    relVolume: relativeVolume(input.volume, input.avgVolume, fraction),
    newHigh52: input.high52 != null && hi > input.high52,
    newLow52: input.low52 != null && lo < input.low52,
    nearDayHigh: input.dayHigh != null && price >= input.dayHigh * 0.9975,
    aboveVwap: input.vwap != null && input.vwap > 0 ? price > input.vwap : null,
  };
}

export type ScanId =
  "gap-up" | "gap-down" | "gainers" | "losers" | "new-highs" | "new-lows" | "volume";

export interface ScanDef {
  id: ScanId;
  label: string;
  /** One plain sentence on what the list shows and why traders watch it. */
  what: string;
  term: string;
}

export const SCANS: readonly ScanDef[] = [
  {
    id: "gap-up",
    label: "Gapping up",
    term: "gap",
    what: "Opened at least 2% above yesterday's close, usually because of news overnight. Day traders watch whether the jump holds or fades.",
  },
  {
    id: "gap-down",
    label: "Gapping down",
    term: "gap",
    what: "Opened at least 2% below yesterday's close.",
  },
  {
    id: "gainers",
    label: "Top gainers",
    term: "dayChange",
    what: "Up the most since yesterday's close.",
  },
  {
    id: "losers",
    label: "Top losers",
    term: "dayChange",
    what: "Down the most since yesterday's close.",
  },
  {
    id: "new-highs",
    label: "New 52-week highs",
    term: "high52",
    what: "Trading above their highest price of the past year. Strong stocks tend to keep making new highs.",
  },
  {
    id: "new-lows",
    label: "New 52-week lows",
    term: "high52",
    what: "Trading below their lowest price of the past year.",
  },
  {
    id: "volume",
    label: "Unusual volume",
    term: "relativeVolume",
    what: "Trading at least twice as many shares as normal for this time of day. Something is going on: news, earnings, a big buyer or seller.",
  },
];

/** Picks and sorts the rows for one scan. */
export function runScan(rows: readonly ScanRow[], id: ScanId, limit = 25): ScanRow[] {
  let out: ScanRow[];
  switch (id) {
    case "gap-up":
      out = rows.filter((r) => r.gapPct != null && r.gapPct >= 0.02);
      out.sort((a, b) => b.gapPct! - a.gapPct!);
      break;
    case "gap-down":
      out = rows.filter((r) => r.gapPct != null && r.gapPct <= -0.02);
      out.sort((a, b) => a.gapPct! - b.gapPct!);
      break;
    case "gainers":
      out = rows.filter((r) => r.changePct > 0);
      out.sort((a, b) => b.changePct - a.changePct);
      break;
    case "losers":
      out = rows.filter((r) => r.changePct < 0);
      out.sort((a, b) => a.changePct - b.changePct);
      break;
    case "new-highs":
      out = rows.filter((r) => r.newHigh52);
      out.sort((a, b) => b.changePct - a.changePct);
      break;
    case "new-lows":
      out = rows.filter((r) => r.newLow52);
      out.sort((a, b) => a.changePct - b.changePct);
      break;
    case "volume":
      out = rows.filter((r) => r.relVolume != null && r.relVolume >= 2);
      out.sort((a, b) => b.relVolume! - a.relVolume!);
      break;
  }
  return out.slice(0, limit);
}

// ---------------------------------------------------------------- live alerts

export type LiveAlertKind = "price" | "move" | "vwap" | "volume";
export type AlertSide = "above" | "below";

/** What a live alert watches for. */
export interface LiveAlertSpec {
  kind: LiveAlertKind;
  symbol: string;
  direction: AlertSide;
  /** kind "price": the price to watch. */
  price?: number;
  /** kind "move": the day's move as a fraction (0.03 = 3%). */
  pct?: number;
  /** kind "volume": times normal volume (2 = twice normal). */
  ratio?: number;
}

/** One check's worth of facts about a stock, from a price snapshot. */
export interface LiveCheck {
  price: number;
  prevClose: number | null;
  /** The last minute's high and low, so a quick spike between checks isn't missed. */
  minuteHigh?: number | null;
  minuteLow?: number | null;
  vwap?: number | null;
  relVolume?: number | null;
}

export interface LiveAlertResult {
  hit: boolean;
  /** For crossing alerts (VWAP): which side the price is on now, to remember for next time. */
  side?: AlertSide;
  /** The value that set it off, for the message. */
  value?: number;
}

/**
 * Whether a live alert goes off. VWAP alerts fire on a cross: the first check
 * only notes which side the price is on, and the alert fires when it changes
 * to the side you asked for.
 */
export function checkLiveAlert(
  spec: LiveAlertSpec,
  c: LiveCheck,
  lastSide?: AlertSide | null,
): LiveAlertResult {
  const up = spec.direction === "above";
  switch (spec.kind) {
    case "price": {
      if (spec.price == null) return { hit: false };
      const hi = Math.max(c.price, c.minuteHigh ?? c.price);
      const lo = Math.min(c.price, c.minuteLow ?? c.price);
      if (up && hi >= spec.price) return { hit: true, value: Math.max(c.price, spec.price) };
      if (!up && lo <= spec.price) return { hit: true, value: Math.min(c.price, spec.price) };
      return { hit: false };
    }
    case "move": {
      if (spec.pct == null || !c.prevClose) return { hit: false };
      const move = c.price / c.prevClose - 1;
      const hit = up ? move >= spec.pct : move <= -spec.pct;
      return { hit, value: move };
    }
    case "vwap": {
      if (!c.vwap) return { hit: false };
      const side: AlertSide = c.price >= c.vwap ? "above" : "below";
      const hit = lastSide != null && lastSide !== side && side === spec.direction;
      return { hit, side, value: c.vwap };
    }
    case "volume": {
      if (spec.ratio == null || c.relVolume == null) return { hit: false };
      return { hit: c.relVolume >= spec.ratio, value: c.relVolume };
    }
  }
}

const usd = (x: number) =>
  `$${x.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** "NVDA trades at or above $150.00" and the like. */
export function describeLiveAlert(spec: LiveAlertSpec): string {
  const s = spec.symbol;
  switch (spec.kind) {
    case "price":
      return `${s} trades at or ${spec.direction} ${usd(spec.price ?? 0)}`;
    case "move":
      return `${s} is ${spec.direction === "above" ? "up" : "down"} ${((spec.pct ?? 0) * 100).toFixed(1)}% or more on the day`;
    case "vwap":
      return `${s} crosses ${spec.direction} its VWAP (today's average price paid)`;
    case "volume":
      return `${s} trades ${spec.ratio ?? 2}× its normal volume for the time of day`;
  }
}

// ---------------------------------------------------------------- risk tools

export interface PositionSizeInput {
  /** Money in the account you trade with. */
  account: number;
  /** Most you're willing to lose on this trade, as a fraction of the account (0.01 = 1%). */
  riskPct: number;
  entry: number;
  /** Where you'll get out if it goes wrong. Below the entry for a buy, above it for a short sale. */
  stop: number;
  /** Never put more than this fraction of the account in one stock (default 25%). */
  maxPositionPct?: number;
}

export interface PositionSize {
  side: "long" | "short";
  shares: number;
  riskPerShare: number;
  /** Dollars lost if the stop is hit (before slippage). */
  riskDollars: number;
  positionValue: number;
  positionPct: number;
  /** What limited the size: the risk budget, the per-stock cap, or the cash in the account. */
  limitedBy: "risk" | "cap" | "cash";
  /** Prices where the trade makes 1, 2 and 3 times what it risks. */
  targets: { r: number; price: number; gain: number }[];
}

/**
 * The classic position-size rule: decide how much you can lose, decide where
 * you're wrong (the stop), and let those two set how many shares to buy.
 */
export function positionSize(input: PositionSizeInput): PositionSize | { error: string } {
  const { account, riskPct, entry, stop } = input;
  const cap = input.maxPositionPct ?? 0.25;
  if (!(account > 0)) return { error: "Enter the money in your trading account." };
  if (!(riskPct > 0) || riskPct > 0.2)
    return { error: "Risk per trade should be between 0.1% and 20% of the account." };
  if (!(entry > 0)) return { error: "Enter the price you plan to buy at." };
  if (!(stop > 0)) return { error: "Enter your stop: the price where you'd admit you're wrong." };
  if (stop === entry) return { error: "The stop can't be the same as the entry price." };
  const side = stop < entry ? "long" : "short";
  const riskPerShare = Math.abs(entry - stop);
  const budget = account * riskPct;
  const byRisk = Math.floor(budget / riskPerShare);
  const byCap = Math.floor((account * cap) / entry);
  const byCash = Math.floor(account / entry);
  const shares = Math.max(0, Math.min(byRisk, byCap, byCash));
  const limitedBy = shares === byRisk ? "risk" : shares === byCap ? "cap" : "cash";
  const dir = side === "long" ? 1 : -1;
  return {
    side,
    shares,
    riskPerShare,
    riskDollars: shares * riskPerShare,
    positionValue: shares * entry,
    positionPct: (shares * entry) / account,
    limitedBy,
    targets: [1, 2, 3].map((r) => ({
      r,
      price: entry + dir * r * riskPerShare,
      gain: shares * r * riskPerShare,
    })),
  };
}

/** A trade you made today, typed in by you (the app never places orders). */
export interface DayTrade {
  id: string;
  symbol: string;
  side: "buy" | "sell";
  shares: number;
  price: number;
  /** Epoch ms. */
  time: number;
}

export interface SymbolDayPnl {
  symbol: string;
  /** Shares still open: positive = you own them, negative = sold short. */
  openShares: number;
  avgCost: number | null;
  realized: number;
  unrealized: number | null;
  last: number | null;
}

export interface DayPnl {
  realized: number;
  unrealized: number;
  total: number;
  symbols: SymbolDayPnl[];
  /** Round trips (opened and closed the same stock today). */
  roundTrips: number;
}

/**
 * Today's profit and loss from your typed-in trades: money locked in by
 * closed trades (realized) plus what open ones are worth at the live price
 * (unrealized). Uses the average cost of what's open.
 */
export function dayPnl(
  trades: readonly DayTrade[],
  prices: Readonly<Record<string, number | null | undefined>>,
): DayPnl {
  const by = new Map<string, DayTrade[]>();
  for (const t of [...trades].sort((a, b) => a.time - b.time)) {
    const list = by.get(t.symbol) ?? [];
    list.push(t);
    by.set(t.symbol, list);
  }
  const symbols: SymbolDayPnl[] = [];
  let roundTrips = 0;
  for (const [symbol, list] of [...by].sort(([a], [b]) => a.localeCompare(b))) {
    let pos = 0;
    let cost = 0; // average price of the open shares
    let realized = 0;
    for (const t of list) {
      const qty = t.side === "buy" ? t.shares : -t.shares;
      if (pos === 0 || Math.sign(pos) === Math.sign(qty)) {
        cost = (cost * Math.abs(pos) + t.price * Math.abs(qty)) / (Math.abs(pos) + Math.abs(qty));
        pos += qty;
        continue;
      }
      // Closing some or all of the open position.
      const closing = Math.min(Math.abs(qty), Math.abs(pos));
      realized += closing * (t.price - cost) * Math.sign(pos);
      roundTrips++;
      const left = Math.abs(qty) - closing;
      pos += Math.sign(qty) * closing;
      if (pos === 0) cost = 0;
      if (left > 0) {
        // Flipped from long to short (or back): the rest opens a new position.
        pos = Math.sign(qty) * left;
        cost = t.price;
      }
    }
    const last = prices[symbol] ?? null;
    const unrealized = pos === 0 ? 0 : last != null ? pos * (last - cost) : null;
    symbols.push({
      symbol,
      openShares: pos,
      avgCost: pos === 0 ? null : cost,
      realized,
      unrealized,
      last,
    });
  }
  const realized = symbols.reduce((s, x) => s + x.realized, 0);
  const unrealized = symbols.reduce((s, x) => s + (x.unrealized ?? 0), 0);
  return { realized, unrealized, total: realized + unrealized, symbols, roundTrips };
}

export type LossLimitLevel = "ok" | "warn" | "hit";

/**
 * Where today's result stands against your daily loss limit. "warn" from
 * three quarters of the limit, "hit" at the limit: the pro habit is to stop
 * trading for the day there.
 */
export function lossLimitState(
  pnl: number,
  limit: number,
): { level: LossLimitLevel; used: number; left: number } {
  if (!(limit > 0)) return { level: "ok", used: 0, left: Infinity };
  const loss = Math.max(0, -pnl);
  const used = loss / limit;
  return {
    level: used >= 1 ? "hit" : used >= 0.75 ? "warn" : "ok",
    used,
    left: Math.max(0, limit - loss),
  };
}

/**
 * The trading day a trade typed in now belongs to: today from the start of
 * pre-market (4 AM New York time), otherwise the last trading day.
 */
export function tradingDate(nowMs: number, calendar: readonly TradingDay[] | null = null): string {
  const m = marketStatus(nowMs, calendar);
  return m.phase !== "closed" && m.today ? m.today.date : m.sessionDay.date;
}

// ---------------------------------------------------------------- desk settings

/** One chart on the desk. Linked charts all follow the ticker you pick. */
export interface DeskChart {
  symbol: string;
  timeframe: Timeframe;
  linked: boolean;
}

export interface DeskSettings {
  /** 1, 2 or 4 charts. */
  layout: 1 | 2 | 4;
  charts: DeskChart[];
  /** Tickers in the desk's watchlist column. */
  watch: string[];
  /** Position-size calculator defaults. */
  account: number;
  riskPct: number;
  maxPositionPct: number;
  /** Daily loss limit in dollars (0 = off). */
  lossLimit: number;
  /** Count today's change in what you own toward the limit, not only typed-in trades. */
  lossLimitIncludesHoldings: boolean;
  /** Pop-up and sound when an alert fires. */
  notify: boolean;
  sound: boolean;
  /** Mid-day "your rule would trigger at this price" heads-ups for strategies you follow. */
  ruleHeadsUps: boolean;
}

export const DEFAULT_DESK: DeskSettings = {
  layout: 4,
  charts: [
    { symbol: "SPY", timeframe: "5Min", linked: false },
    { symbol: "QQQ", timeframe: "5Min", linked: false },
    { symbol: "AAPL", timeframe: "5Min", linked: true },
    { symbol: "AAPL", timeframe: "1Min", linked: true },
  ],
  watch: ["SPY", "QQQ", "AAPL", "MSFT", "NVDA", "AMZN", "TSLA", "META"],
  account: 10_000,
  riskPct: 0.01,
  maxPositionPct: 0.25,
  lossLimit: 200,
  lossLimitIncludesHoldings: false,
  notify: true,
  sound: true,
  ruleHeadsUps: true,
};

const TICKER_RE = /^[A-Z][A-Z0-9.-]{0,9}$/;
const clamp = (x: unknown, lo: number, hi: number, d: number) => {
  const n = Number(x);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const sym = (x: unknown, d: string) => {
  const s = String(x ?? "")
    .trim()
    .toUpperCase();
  return TICKER_RE.test(s) ? s : d;
};

/** Fills gaps and clamps values, so old or hand-edited documents always work. */
export function normalizeDesk(input: unknown): DeskSettings {
  const o = (input && typeof input === "object" ? input : {}) as Partial<Record<string, unknown>>;
  const layout =
    o.layout === 1 || o.layout === 2 || o.layout === 4 ? o.layout : DEFAULT_DESK.layout;
  const raw = Array.isArray(o.charts) ? o.charts : [];
  const charts: DeskChart[] = DEFAULT_DESK.charts.map((d, i) => {
    const c = (raw[i] ?? {}) as Partial<DeskChart>;
    return {
      symbol: sym(c.symbol, d.symbol),
      timeframe: isTimeframe(c.timeframe) ? c.timeframe : d.timeframe,
      linked: typeof c.linked === "boolean" ? c.linked : d.linked,
    };
  });
  const watch = Array.isArray(o.watch)
    ? [...new Set(o.watch.map((s) => sym(s, "")).filter(Boolean))].slice(0, 25)
    : DEFAULT_DESK.watch;
  const bool = (k: keyof DeskSettings) =>
    typeof o[k] === "boolean" ? (o[k] as boolean) : (DEFAULT_DESK[k] as boolean);
  return {
    layout,
    charts,
    watch,
    account: clamp(o.account, 0, 1e9, DEFAULT_DESK.account),
    riskPct: clamp(o.riskPct, 0.001, 0.2, DEFAULT_DESK.riskPct),
    maxPositionPct: clamp(o.maxPositionPct, 0.01, 1, DEFAULT_DESK.maxPositionPct),
    lossLimit: clamp(o.lossLimit, 0, 1e9, DEFAULT_DESK.lossLimit),
    lossLimitIncludesHoldings: bool("lossLimitIncludesHoldings"),
    notify: bool("notify"),
    sound: bool("sound"),
    ruleHeadsUps: bool("ruleHeadsUps"),
  };
}

/** What the free data can and can't do, said once and reused across the pages. */
export const FREE_FEED_NOTE =
  "Live prices and minute candles come from Alpaca's free feed, which sees trades on one exchange (IEX), roughly 2 to 3% of all US trading. Prices track the market within a few cents, but volume numbers are IEX's share only, so they're compared with IEX's own averages.";
