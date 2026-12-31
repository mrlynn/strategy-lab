/**
 * Live prices for the ticker: the market's trading hours in New York, and how
 * a stream of trades turns into "price, change, and a tiny chart of the day".
 *
 * Everything here is pure (no network, no clock unless passed in) so it can be
 * tested and shared by the server feed and the browser.
 */

/** Where the market is in its day, in plain words. */
export type MarketPhase = "pre" | "open" | "after" | "closed";

/** One trading day's hours, New York wall clock ("09:30", "16:00"). */
export interface TradingDay {
  date: string; // YYYY-MM-DD
  open: string; // regular session start, "09:30"
  close: string; // regular session end, "16:00" (or "13:00" on half days)
}

/** Pre-market starts at 4 AM New York time; after-hours trading ends at 8 PM. */
export const PRE_MARKET_START = "04:00";
export const AFTER_HOURS_END = "20:00";
/** The ticker's mini chart has one point per 5 minutes of the regular session. */
export const SPARK_MINUTES = 5;

/**
 * NYSE holidays and half days, used only when Alpaca's calendar can't be
 * reached. Source: nyse.com/markets/hours-calendars. Update late 2027.
 */
export const FALLBACK_HOLIDAYS: readonly string[] = [
  "2026-01-01",
  "2026-01-19",
  "2026-02-16",
  "2026-04-03",
  "2026-05-25",
  "2026-06-19",
  "2026-07-03",
  "2026-09-07",
  "2026-11-26",
  "2026-12-25",
  "2027-01-01",
  "2027-01-18",
  "2027-02-15",
  "2027-03-26",
  "2027-05-31",
  "2027-06-18",
  "2027-07-05",
  "2027-09-06",
  "2027-11-25",
  "2027-12-24",
];
export const FALLBACK_HALF_DAYS: readonly string[] = ["2026-11-27", "2026-12-24", "2027-11-26"];

// ---------------------------------------------------------------- New York time

const nyFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  weekday: "short",
});

export interface NyClock {
  date: string; // YYYY-MM-DD
  /** Minutes after midnight, New York time. */
  minutes: number;
  /** 0 = Sunday. */
  weekday: number;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function nyClock(ms: number): NyClock {
  const p: Record<string, string> = {};
  for (const part of nyFmt.formatToParts(new Date(ms))) p[part.type] = part.value;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    minutes: Number(p.hour) * 60 + Number(p.minute) + Number(p.second) / 60,
    weekday: WEEKDAYS.indexOf(p.weekday!),
  };
}

export function hhmmToMinutes(s: string): number {
  const [h, m] = s.replace(/^(\d{2})(\d{2})$/, "$1:$2").split(":");
  return Number(h) * 60 + Number(m);
}

/** The instant (epoch ms) of a New York wall-clock time on a given date. Handles daylight saving. */
export function nyTimeToMs(date: string, hhmm: string): number {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const mins = hhmmToMinutes(hhmm);
  // Guess as if New York were UTC, then correct by the offset at that moment (twice, for DST edges).
  let ms = Date.UTC(y, mo - 1, d, 0, mins);
  for (let i = 0; i < 2; i++) {
    const c = nyClock(ms);
    const diff =
      (c.date === date ? c.minutes : c.date < date ? c.minutes - 1440 : c.minutes + 1440) - mins;
    ms -= Math.round(diff) * 60_000;
  }
  return ms;
}

function shiftDate(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** A trading day from the built-in holiday list, or null on weekends and holidays. */
export function fallbackTradingDay(date: string): TradingDay | null {
  const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (wd === 0 || wd === 6 || FALLBACK_HOLIDAYS.includes(date)) return null;
  return { date, open: "09:30", close: FALLBACK_HALF_DAYS.includes(date) ? "13:00" : "16:00" };
}

/**
 * Looks a day up in the calendar we were given (Alpaca's, which knows every
 * holiday and half day), falling back to the built-in list for dates outside it.
 */
export function tradingDayOn(
  date: string,
  calendar: readonly TradingDay[] | null,
): TradingDay | null {
  if (calendar?.length) {
    const first = calendar[0]!.date;
    const last = calendar[calendar.length - 1]!.date;
    if (date >= first && date <= last) return calendar.find((d) => d.date === date) ?? null;
  }
  return fallbackTradingDay(date);
}

export function stepTradingDay(
  from: string,
  dir: 1 | -1,
  calendar: readonly TradingDay[] | null,
): TradingDay {
  let d = from;
  for (let i = 0; i < 15; i++) {
    d = shiftDate(d, dir);
    const t = tradingDayOn(d, calendar);
    if (t) return t;
  }
  return { date: shiftDate(from, dir), open: "09:30", close: "16:00" };
}

export interface MarketStatus {
  phase: MarketPhase;
  /** The trading day the ticker's prices belong to: today once the bell rings, else the last one. */
  sessionDay: TradingDay;
  /** Today, if the market trades today. */
  today: TradingDay | null;
  /** When the phase next changes (epoch ms). */
  nextChangeAt: number;
  /** What happens then. */
  nextChange: "pre" | "open" | "close" | "after-end";
}

/** Is the stock market open right now, and when does that change? */
export function marketStatus(nowMs: number, calendar: readonly TradingDay[] | null): MarketStatus {
  const ny = nyClock(nowMs);
  const today = tradingDayOn(ny.date, calendar);
  const prev = stepTradingDay(ny.date, -1, calendar);
  const next = stepTradingDay(ny.date, 1, calendar);
  const at = (d: TradingDay, t: string) => nyTimeToMs(d.date, t);

  if (today) {
    const pre = hhmmToMinutes(PRE_MARKET_START);
    const open = hhmmToMinutes(today.open);
    const close = hhmmToMinutes(today.close);
    const end = hhmmToMinutes(AFTER_HOURS_END);
    if (ny.minutes < pre)
      return {
        phase: "closed",
        sessionDay: prev,
        today,
        nextChangeAt: at(today, PRE_MARKET_START),
        nextChange: "pre",
      };
    if (ny.minutes < open)
      return {
        phase: "pre",
        sessionDay: prev,
        today,
        nextChangeAt: at(today, today.open),
        nextChange: "open",
      };
    if (ny.minutes < close)
      return {
        phase: "open",
        sessionDay: today,
        today,
        nextChangeAt: at(today, today.close),
        nextChange: "close",
      };
    if (ny.minutes < end)
      return {
        phase: "after",
        sessionDay: today,
        today,
        nextChangeAt: at(today, AFTER_HOURS_END),
        nextChange: "after-end",
      };
    return {
      phase: "closed",
      sessionDay: today,
      today,
      nextChangeAt: at(next, PRE_MARKET_START),
      nextChange: "pre",
    };
  }
  return {
    phase: "closed",
    sessionDay: prev,
    today: null,
    nextChangeAt: at(next, PRE_MARKET_START),
    nextChange: "pre",
  };
}

/** The next regular-session opening bell after `nowMs` (epoch ms). */
export function nextOpenAt(nowMs: number, calendar: readonly TradingDay[] | null): number {
  const ny = nyClock(nowMs);
  const today = tradingDayOn(ny.date, calendar);
  if (today && ny.minutes < hhmmToMinutes(today.open)) return nyTimeToMs(today.date, today.open);
  const next = stepTradingDay(ny.date, 1, calendar);
  return nyTimeToMs(next.date, next.open);
}

/** Number of 5-minute points in a session (78 on a normal day, 42 on a half day). */
export function sparkLength(day: TradingDay): number {
  return Math.ceil((hhmmToMinutes(day.close) - hhmmToMinutes(day.open)) / SPARK_MINUTES);
}

/**
 * The newest trading day whose official close should be stored by now: today
 * from half an hour after the bell, otherwise the trading day before.
 */
export function lastSettledDay(nowMs: number, calendar: readonly TradingDay[] | null): string {
  const ny = nyClock(nowMs);
  const today = tradingDayOn(ny.date, calendar);
  // Downloads start at 4:30 PM even on half days.
  if (today && ny.minutes >= hhmmToMinutes("16:30")) return today.date;
  return stepTradingDay(ny.date, -1, calendar).date;
}

// ---------------------------------------------------------------- quotes

/** Where a price came from, shown in the tooltip. */
export type QuoteSource = "alpaca" | "finnhub" | "close";

/** A price traded before the opening bell or after the closing bell. */
export interface ExtendedPrice {
  kind: "pre" | "after";
  price: number;
  /** Versus the regular-session price below, e.g. 0.004 = +0.4%. */
  changePct: number;
  time: number; // epoch ms
}

/** What the ticker shows for one stock. */
export interface LiveQuote {
  symbol: string;
  /** The trading day `price` belongs to. */
  day: string;
  /** Latest regular-session price: live while the market is open, else that day's close. */
  price: number | null;
  /** The close of the trading day before `day`, which the change is measured from. */
  prevClose: number | null;
  /** Dollar and fractional change vs prevClose (0.012 = +1.2%). */
  change: number | null;
  changePct: number | null;
  /** Pre-market or after-hours price, when there's been a trade since the last bell. */
  ext: ExtendedPrice | null;
  /** Price every 5 minutes through the session (null = no trade yet in that slot). */
  spark: (number | null)[];
  /** Epoch ms of the newest price. */
  time: number | null;
  source: QuoteSource;
}

export interface LiveTrade {
  symbol: string;
  price: number;
  time: number; // epoch ms
}

function withChange(q: LiveQuote): LiveQuote {
  if (q.price == null || q.prevClose == null || q.prevClose <= 0)
    return { ...q, change: null, changePct: null };
  return { ...q, change: q.price - q.prevClose, changePct: q.price / q.prevClose - 1 };
}

export function emptyQuote(symbol: string, day: TradingDay): LiveQuote {
  return {
    symbol,
    day: day.date,
    price: null,
    prevClose: null,
    change: null,
    changePct: null,
    ext: null,
    spark: Array(sparkLength(day)).fill(null),
    time: null,
    source: "close",
  };
}

/** Index of the 5-minute slot a moment falls in, or -1 outside the regular session. */
export function sparkIndex(timeMs: number, day: TradingDay): number {
  const open = nyTimeToMs(day.date, day.open);
  const close = nyTimeToMs(day.date, day.close);
  if (timeMs < open || timeMs >= close) return -1;
  return Math.floor((timeMs - open) / (SPARK_MINUTES * 60_000));
}

/**
 * Folds one trade into a quote. A regular-hours trade moves the price and the
 * chart; one before the bell or after the close becomes the extended price.
 * The first trade of a new session rolls the quote over to that day.
 */
export function applyTrade(
  q: LiveQuote,
  t: LiveTrade,
  calendar: readonly TradingDay[] | null,
  source: QuoteSource,
): LiveQuote {
  if (!(t.price > 0)) return q;
  const ny = nyClock(t.time);
  const day = tradingDayOn(ny.date, calendar);
  if (!day) return q; // A stray print on a holiday or weekend.
  const open = hhmmToMinutes(day.open);
  const close = hhmmToMinutes(day.close);

  if (ny.minutes >= open && ny.minutes < close) {
    let next = q;
    if (q.day !== day.date) {
      if (q.day > day.date) return q; // An old trade arriving late.
      // New session: yesterday's close becomes the base for today's change.
      next = { ...emptyQuote(q.symbol, day), prevClose: q.price ?? q.prevClose };
    }
    if (next.time != null && t.time < next.time && next.day === day.date) {
      // Out-of-order print: keep the price, but still fill its chart slot if empty.
      const i = sparkIndex(t.time, day);
      if (i >= 0 && next.spark[i] == null) {
        const spark = next.spark.slice();
        spark[i] = t.price;
        return { ...next, spark };
      }
      return next;
    }
    const spark = next.spark.slice();
    const i = sparkIndex(t.time, day);
    if (i >= 0) spark[i] = t.price;
    return withChange({ ...next, price: t.price, spark, time: t.time, ext: null, source });
  }

  // Extended hours. Before today's open the reference is the last session's close.
  const kind = ny.minutes < open ? "pre" : "after";
  // After-hours prints only make sense next to that same day's close; pre-market
  // ones next to the last session's (the quote's day is still that session).
  if (kind === "after" && q.day !== day.date) return q;
  if (kind === "pre" && q.day >= day.date) return q;
  if (q.ext && t.time < q.ext.time) return q;
  if (q.price == null || q.price <= 0) return q;
  return {
    ...q,
    ext: { kind, price: t.price, changePct: t.price / q.price - 1, time: t.time },
    time: Math.max(q.time ?? 0, t.time),
    source,
  };
}

/** Pre-market prices from yesterday's evening are stale once a new day starts trading. */
export function dropStaleExtended(q: LiveQuote, status: MarketStatus): LiveQuote {
  if (!q.ext) return q;
  const extDay = nyClock(q.ext.time).date;
  const keep =
    (q.ext.kind === "after" &&
      extDay === q.day &&
      status.sessionDay.date === q.day &&
      (status.phase === "after" || status.phase === "closed")) ||
    (q.ext.kind === "pre" && status.phase === "pre" && status.today?.date === extDay);
  return keep ? q : { ...q, ext: null };
}

/** Plain-language name for a phase, for badges. */
export const PHASE_LABEL: Record<MarketPhase, string> = {
  pre: "Pre-market",
  open: "Market open",
  after: "After hours",
  closed: "Market closed",
};

// ---------------------------------------------------------------- REST snapshots

/** The parts of Alpaca's snapshot we use. https://docs.alpaca.markets/reference/stocksnapshots-1 */
export interface SnapshotLike {
  latestTrade?: { t: string; p: number } | null;
  dailyBar?: { t: string; c: number } | null;
  prevDailyBar?: { t: string; c: number } | null;
}

/**
 * Builds a quote from a REST snapshot (used at start-up, and every so often to
 * catch anything the live stream missed). `status` says which session we're in.
 */
export function quoteFromSnapshot(
  symbol: string,
  snap: SnapshotLike,
  status: MarketStatus,
  calendar: readonly TradingDay[] | null,
  source: QuoteSource = "alpaca",
): LiveQuote | null {
  const daily = snap.dailyBar;
  if (!daily || !(daily.c > 0)) return null;
  const dailyDate = nyClock(Date.parse(daily.t)).date;
  const prev = snap.prevDailyBar?.c && snap.prevDailyBar.c > 0 ? snap.prevDailyBar.c : null;
  const session = status.sessionDay;
  const started =
    status.phase === "open" ||
    status.phase === "after" ||
    (status.phase === "closed" && session.date === status.today?.date);

  let q: LiveQuote;
  if (dailyDate === session.date || !started || dailyDate > session.date) {
    const day = tradingDayOn(dailyDate, calendar) ?? {
      date: dailyDate,
      open: "09:30",
      close: "16:00",
    };
    q = withChange({ ...emptyQuote(symbol, day), price: daily.c, prevClose: prev, source });
  } else {
    // Today's session is under way but this stock hasn't traded on IEX yet: flat so far.
    q = withChange({ ...emptyQuote(symbol, session), price: daily.c, prevClose: daily.c, source });
  }
  const lt = snap.latestTrade;
  if (lt && lt.p > 0) {
    const time = Date.parse(lt.t);
    if (Number.isFinite(time)) q = applyTrade(q, { symbol, price: lt.p, time }, calendar, source);
  }
  return dropStaleExtended(q, status);
}

/** Fills the mini chart from 5-minute bars (each bar's close goes in its slot). */
export function withSparkBars(
  q: LiveQuote,
  bars: readonly { t: string; c: number }[],
  calendar: readonly TradingDay[] | null,
): LiveQuote {
  const day = tradingDayOn(q.day, calendar);
  if (!day || !bars.length) return q;
  const spark =
    q.spark.length === sparkLength(day) ? q.spark.slice() : Array(sparkLength(day)).fill(null);
  let changed = false;
  for (const b of bars) {
    const i = sparkIndex(Date.parse(b.t), day);
    if (i < 0 || !(b.c > 0)) continue;
    // A live trade may already be newer than the bar for the current slot.
    if (spark[i] == null || i < spark.length - 1) {
      spark[i] = b.c;
      changed = true;
    }
  }
  return changed ? { ...q, spark } : q;
}

/**
 * Swaps in the official closing price from the nightly download once it has
 * the same day: IEX's last trade can be a few cents off the official close.
 */
export function withOfficialClose(
  q: LiveQuote,
  official: { date: string; close: number; dayChange: number | null } | undefined,
  status: MarketStatus,
): LiveQuote {
  if (!official || official.close <= 0) return q;
  const sessionOver = !(status.phase === "open" && status.sessionDay.date === q.day);
  if (official.date === q.day && sessionOver) {
    const prevClose =
      official.dayChange != null && official.dayChange > -1
        ? official.close / (1 + official.dayChange)
        : q.prevClose;
    const next = withChange({ ...q, price: official.close, prevClose });
    return next.ext
      ? { ...next, ext: { ...next.ext, changePct: next.ext.price / official.close - 1 } }
      : next;
  }
  return q;
}

/** A quote from the last stored close alone, when no live source is set up. */
export function quoteFromClose(
  symbol: string,
  official: { date: string; close: number; dayChange: number | null },
): LiveQuote {
  const day = { date: official.date, open: "09:30", close: "16:00" };
  const prevClose =
    official.dayChange != null && official.dayChange > -1
      ? official.close / (1 + official.dayChange)
      : null;
  return withChange({ ...emptyQuote(symbol, day), spark: [], price: official.close, prevClose });
}

// ---------------------------------------------------------------- feed status (server -> browser)

export type StreamState = "off" | "connecting" | "connected" | "error";

/** How fresh the ticker's prices are, for the badge and its tooltip. */
export interface LiveFeedStatus {
  phase: MarketPhase;
  sessionDay: string;
  nextChangeAt: number;
  nextChange: MarketStatus["nextChange"];
  nextOpenAt: number;
  /** live = prices stream in as trades happen; polling = refreshed every so often; close = last close only. */
  mode: "live" | "polling" | "close";
  /** Seconds between refreshes when polling. */
  pollSeconds: number | null;
  alpaca: StreamState;
  finnhub: StreamState;
  /** A plain-language problem to show in the tooltip, if any. */
  problem: string | null;
  /** True when no live source is set up (no Alpaca or Finnhub key). */
  noKeys: boolean;
}

export type LiveMessage =
  | { type: "init"; quotes: LiveQuote[]; status: LiveFeedStatus }
  | { type: "quotes"; quotes: LiveQuote[] }
  | { type: "status"; status: LiveFeedStatus };

/**
 * Combines a fresh REST snapshot with what the live stream already built,
 * keeping whichever price is newer and the mini chart from both.
 */
export function mergeQuote(old: LiveQuote | undefined, fresh: LiveQuote): LiveQuote {
  if (!old || fresh.day > old.day) return fresh;
  if (old.day > fresh.day) return old;
  const spark =
    fresh.spark.length === old.spark.length
      ? fresh.spark.map((v, i) => v ?? old.spark[i] ?? null)
      : old.spark.length
        ? old.spark
        : fresh.spark;
  if ((old.time ?? 0) > (fresh.time ?? 0)) return { ...old, spark };
  return { ...fresh, spark };
}
