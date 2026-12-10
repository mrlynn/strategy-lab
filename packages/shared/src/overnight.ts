/**
 * The Overnight page: what happened between yesterday's 4 PM close and the
 * next 9:30 AM opening bell. After-hours and pre-market trading, earnings that
 * came out while the market was shut, how markets abroad did, and which of
 * your own stocks are set to open far from where they closed.
 *
 * Everything here is pure (no network, no clock unless passed in) so it can be
 * tested and shared by the server and the browser.
 */
import {
  AFTER_HOURS_END,
  PRE_MARKET_START,
  marketStatus,
  nyClock,
  nyTimeToMs,
  stepTradingDay,
  tradingDayOn,
  type MarketPhase,
  type TradingDay,
} from "./live-quotes";

// ---------------------------------------------------------------- the window

/**
 * Where we are in the overnight stretch, in plain words:
 * - "after-hours": 4 PM to 8 PM, right after the close.
 * - "overnight": 8 PM to 4 AM (and weekends/holidays): US stocks barely trade,
 *   but Asia and Europe do, and so does Bitcoin.
 * - "pre-market": 4 AM to the 9:30 opening bell.
 * - "open": the market is open; the page shows how last night set up today.
 */
export type OvernightStage = "after-hours" | "overnight" | "pre-market" | "open";

export interface OvernightWindow {
  phase: MarketPhase;
  stage: OvernightStage;
  /** The trading day whose 4 PM close every overnight change is measured from. */
  refDay: TradingDay;
  /** That close (epoch ms). */
  refCloseAt: number;
  /** 8 PM on the reference day, when after-hours trading stops. */
  afterEndAt: number;
  /** The trading day we're heading into (today, once the market is open). */
  nextDay: TradingDay;
  /** 4 AM on that day, when pre-market trading starts. */
  preStartAt: number;
  /** Its opening bell. */
  nextOpenAt: number;
}

export function overnightWindow(
  nowMs: number,
  calendar: readonly TradingDay[] | null = null,
): OvernightWindow {
  const m = marketStatus(nowMs, calendar);
  const ny = nyClock(nowMs);
  let refDay: TradingDay;
  let nextDay: TradingDay;
  if (m.phase === "open") {
    nextDay = m.today!;
    refDay = stepTradingDay(nextDay.date, -1, calendar);
  } else if (m.phase === "pre") {
    nextDay = m.today!;
    refDay = m.sessionDay;
  } else {
    refDay = m.sessionDay;
    // Before 4 AM on a trading day, today is still the next session.
    const today = tradingDayOn(ny.date, calendar);
    nextDay = today && today.date > refDay.date ? today : stepTradingDay(refDay.date, 1, calendar);
  }
  const stage: OvernightStage =
    m.phase === "open"
      ? "open"
      : m.phase === "pre"
        ? "pre-market"
        : m.phase === "after"
          ? "after-hours"
          : "overnight";
  return {
    phase: m.phase,
    stage,
    refDay,
    refCloseAt: nyTimeToMs(refDay.date, refDay.close),
    afterEndAt: nyTimeToMs(refDay.date, AFTER_HOURS_END),
    nextDay,
    preStartAt: nyTimeToMs(nextDay.date, PRE_MARKET_START),
    nextOpenAt: nyTimeToMs(nextDay.date, nextDay.open),
  };
}

export const STAGE_TEXT: Record<OvernightStage, { label: string; text: string }> = {
  "after-hours": {
    label: "After hours",
    text: "The market closed at 4 PM, but trading carries on until 8 PM with fewer people. Earnings often come out now.",
  },
  overnight: {
    label: "Overnight",
    text: "US stocks have mostly stopped trading. Asia and then Europe are trading, and Bitcoin never stops. Pre-market trading starts at 4 AM New York time.",
  },
  "pre-market": {
    label: "Pre-market",
    text: "Trading started at 4 AM and the opening bell is at 9:30. Prices now hint at where stocks will open, but few shares trade, so they jump around.",
  },
  open: {
    label: "Market open",
    text: "The market is open. This page shows how last night set up today: what moved before the bell and how stocks actually opened.",
  },
};

// ---------------------------------------------------------------- one stock

/** A candle from the extended-hours session (30 minutes here). */
export interface ExtBar {
  t: number; // start, epoch ms
  c: number;
  v: number;
}

export interface OvernightInput {
  symbol: string;
  /** The regular-session close on the reference day. */
  refClose: number | null;
  /** Candles after that close, up to the opening bell, oldest first. */
  bars: readonly ExtBar[];
  /** A newer real-time trade, if there is one (it beats the delayed candles). */
  live?: { price: number; t: number } | null;
  /** Today's official opening price, once the market is open. */
  open?: number | null;
}

export interface OvernightQuote {
  symbol: string;
  refClose: number;
  /** Last after-hours price (4 to 8 PM) and its change from the close. */
  afterPrice: number | null;
  afterChange: number | null;
  afterVolume: number;
  /** Last pre-market price (4 AM to the bell) and its change from the close. */
  prePrice: number | null;
  prePriceChange: number | null;
  preVolume: number;
  /** The latest price we have, from whichever came last (or today's open). */
  price: number | null;
  /** `price` against the reference close, e.g. 0.031 = +3.1%. */
  change: number | null;
  /** When `price` traded (epoch ms). */
  priceAt: number | null;
  /** Where `price` came from: a 15-minute-delayed candle, a live trade, or today's open. */
  source: "delayed" | "live" | "open" | null;
  /** Shares traded outside regular hours, after the close and before the bell. */
  volume: number;
  /** So few shares traded that the price may not mean much. */
  thin: boolean;
  /** Closing prices through the night, for a tiny chart (reference close first). */
  points: number[];
}

/** Under this many shares traded out of hours, a price is treated as "thin". */
export const THIN_VOLUME = 5_000;

export function overnightQuote(input: OvernightInput, win: OvernightWindow): OvernightQuote | null {
  const ref = input.refClose;
  if (!ref || !(ref > 0)) return null;
  const pct = (p: number | null) => (p == null ? null : p / ref - 1);
  const bars = input.bars.filter((b) => b.t >= win.refCloseAt && b.t < win.nextOpenAt && b.c > 0);
  const after = bars.filter((b) => b.t < win.afterEndAt);
  const pre = bars.filter((b) => b.t >= win.preStartAt);
  const afterPrice = after.at(-1)?.c ?? null;
  const prePrice = pre.at(-1)?.c ?? null;
  const afterVolume = after.reduce((a, b) => a + b.v, 0);
  const preVolume = pre.reduce((a, b) => a + b.v, 0);
  const last = bars.at(-1) ?? null;

  let price: number | null = last?.c ?? null;
  let priceAt: number | null = last ? last.t : null;
  let source: OvernightQuote["source"] = last ? "delayed" : null;
  const live = input.live;
  if (
    live &&
    live.price > 0 &&
    live.t >= win.refCloseAt &&
    live.t < win.nextOpenAt &&
    (priceAt == null || live.t > priceAt)
  ) {
    price = live.price;
    priceAt = live.t;
    source = "live";
  }
  if (win.stage === "open" && input.open && input.open > 0) {
    price = input.open;
    priceAt = win.nextOpenAt;
    source = "open";
  }
  const volume = afterVolume + preVolume;
  return {
    symbol: input.symbol,
    refClose: ref,
    afterPrice,
    afterChange: pct(afterPrice),
    afterVolume,
    prePrice,
    prePriceChange: pct(prePrice),
    preVolume,
    price,
    change: pct(price),
    priceAt,
    source,
    volume,
    thin: source !== "open" && volume < THIN_VOLUME,
    points: [ref, ...bars.map((b) => b.c)],
  };
}

// ---------------------------------------------------------------- movers

/**
 * Biggest overnight gainers and losers. Thin prices are left out: one trade of
 * 10 shares can make a stock look up 8% when nobody really cares.
 */
export function overnightMovers<T extends OvernightQuote>(
  quotes: readonly T[],
  { limit = 10, minMove = 0.01 }: { limit?: number; minMove?: number } = {},
): { up: T[]; down: T[] } {
  const ok = quotes.filter((q) => q.change != null && !q.thin && Math.abs(q.change) >= minMove);
  return {
    up: ok
      .filter((q) => q.change! > 0)
      .sort((a, b) => b.change! - a.change!)
      .slice(0, limit),
    down: ok
      .filter((q) => q.change! < 0)
      .sort((a, b) => a.change! - b.change!)
      .slice(0, limit),
  };
}

// ---------------------------------------------------------------- earnings

/** One company's report, as Finnhub's earnings calendar lists it. */
export interface EarningsResult {
  symbol: string;
  date: string;
  /** "bmo" before the open, "amc" after the close, "dmh" during the day, "" unknown. */
  hour: string;
  epsActual: number | null;
  epsEstimate: number | null;
  revenueActual: number | null;
  revenueEstimate: number | null;
}

export type Surprise = "beat" | "miss" | "inline" | "pending" | "unknown";

/** Within this share of the estimate counts as "about as expected". */
export const INLINE_BAND = 0.02;
/** Sales forecasts are much closer to the mark, so the band is tighter. */
export const REVENUE_INLINE_BAND = 0.005;

/** Did the number beat what analysts expected? Returns the verdict and the surprise. */
export function surprise(
  actual: number | null | undefined,
  estimate: number | null | undefined,
  band = INLINE_BAND,
): { verdict: Surprise; pct: number | null } {
  if (actual == null) return { verdict: "pending", pct: null };
  if (estimate == null) return { verdict: "unknown", pct: null };
  const diff = actual - estimate;
  const base = Math.abs(estimate);
  const pct = base > 0 ? diff / base : null;
  // Tiny earnings (a few cents) make percentages silly; a cent either way is "about as expected".
  const inline = base > 0 ? Math.abs(diff) <= Math.max(base * band, 0.005) : Math.abs(diff) < 0.005;
  return { verdict: inline ? "inline" : diff > 0 ? "beat" : "miss", pct };
}

export const SURPRISE_TEXT: Record<Surprise, string> = {
  beat: "Beat",
  miss: "Missed",
  inline: "As expected",
  pending: "Not out yet",
  unknown: "No forecast",
};

/** Reports that landed while the market was shut: after yesterday's close, or before today's bell. */
export function overnightEarnings<T extends Pick<EarningsResult, "date" | "hour">>(
  all: readonly T[],
  win: OvernightWindow,
): T[] {
  return all.filter(
    (e) =>
      (e.date === win.refDay.date && e.hour === "amc") ||
      (e.date === win.nextDay.date && e.hour === "bmo"),
  );
}

/** One plain sentence on a report and how the stock took it. */
export function earningsSentence(e: EarningsResult, change: number | null): string {
  const eps = surprise(e.epsActual, e.epsEstimate);
  const rev = surprise(e.revenueActual, e.revenueEstimate, REVENUE_INLINE_BAND);
  const when = e.hour === "amc" ? "after the close" : e.hour === "bmo" ? "before the bell" : "";
  if (eps.verdict === "pending")
    return `${e.symbol} is due to report ${when || "soon"}; the numbers aren't out yet.`;
  const parts: string[] = [];
  if (eps.verdict === "beat" || eps.verdict === "miss")
    parts.push(`${eps.verdict === "beat" ? "beat" : "missed"} the profit forecast`);
  else if (eps.verdict === "inline") parts.push("matched the profit forecast");
  if (rev.verdict === "beat" || rev.verdict === "miss")
    parts.push(`${rev.verdict === "beat" ? "beat" : "missed"} on sales`);
  const what = parts.length ? parts.join(" and ") : "reported";
  const move =
    change == null
      ? ""
      : Math.abs(change) < 0.005
        ? ", and the stock has barely moved"
        : `, and the stock is ${change > 0 ? "up" : "down"} ${pctText(Math.abs(change))} since the close`;
  return `${e.symbol} ${what}${move}.`;
}

// ---------------------------------------------------------------- world markets

export type WorldRegion = "Asia" | "Europe";

export interface WorldMarket {
  /** A US-listed fund that holds that country's stocks. */
  symbol: string;
  country: string;
  region: WorldRegion;
  /** The main stock exchange, its time zone and regular hours (local time). */
  exchange: string;
  tz: string;
  open: string;
  close: string;
  /** One sentence on what the fund holds. */
  what: string;
}

/**
 * Foreign markets, seen through US funds that hold their stocks. Those funds
 * start trading at 4 AM New York time, when Asia has closed and Europe is
 * half way through its day, so their pre-market move is a free, honest
 * read of how those markets did overnight. Exchange hours are approximate and
 * ignore local holidays.
 */
export const WORLD_MARKETS: readonly WorldMarket[] = [
  {
    symbol: "EWJ",
    country: "Japan",
    region: "Asia",
    exchange: "Tokyo",
    tz: "Asia/Tokyo",
    open: "09:00",
    close: "15:30",
    what: "Big Japanese companies like Toyota, Sony and Mitsubishi.",
  },
  {
    symbol: "FXI",
    country: "China",
    region: "Asia",
    exchange: "Hong Kong",
    tz: "Asia/Hong_Kong",
    open: "09:30",
    close: "16:00",
    what: "The 50 largest Chinese companies traded in Hong Kong, like Tencent and Alibaba.",
  },
  {
    symbol: "EWY",
    country: "South Korea",
    region: "Asia",
    exchange: "Seoul",
    tz: "Asia/Seoul",
    open: "09:00",
    close: "15:30",
    what: "Korean companies, led by Samsung and SK Hynix (big chip makers).",
  },
  {
    symbol: "EWT",
    country: "Taiwan",
    region: "Asia",
    exchange: "Taipei",
    tz: "Asia/Taipei",
    open: "09:00",
    close: "13:30",
    what: "Taiwanese companies, led by TSMC, which makes most of the world's advanced chips.",
  },
  {
    symbol: "INDA",
    country: "India",
    region: "Asia",
    exchange: "Mumbai",
    tz: "Asia/Kolkata",
    open: "09:15",
    close: "15:30",
    what: "Large Indian companies like Reliance, HDFC Bank and Infosys.",
  },
  {
    symbol: "EWU",
    country: "United Kingdom",
    region: "Europe",
    exchange: "London",
    tz: "Europe/London",
    open: "08:00",
    close: "16:30",
    what: "Big British companies like Shell, AstraZeneca and HSBC.",
  },
  {
    symbol: "EWG",
    country: "Germany",
    region: "Europe",
    exchange: "Frankfurt",
    tz: "Europe/Berlin",
    open: "09:00",
    close: "17:30",
    what: "Big German companies like SAP, Siemens and Allianz.",
  },
  {
    symbol: "EWQ",
    country: "France",
    region: "Europe",
    exchange: "Paris",
    tz: "Europe/Paris",
    open: "09:00",
    close: "17:30",
    what: "Big French companies like LVMH, TotalEnergies and Airbus.",
  },
  {
    symbol: "VGK",
    country: "All of Europe",
    region: "Europe",
    exchange: "Europe",
    tz: "Europe/Berlin",
    open: "09:00",
    close: "17:30",
    what: "About 1,200 companies across Europe, so a broad read of the whole region.",
  },
];

/** US stock-market funds that trade before the bell: the free stand-in for futures. */
export const US_PREVIEW: readonly { symbol: string; name: string; what: string }[] = [
  {
    symbol: "SPY",
    name: "S&P 500",
    what: "The 500 biggest US companies; the usual yardstick for 'the market'.",
  },
  { symbol: "QQQ", name: "Nasdaq 100", what: "The 100 biggest Nasdaq companies, heavy in tech." },
  { symbol: "DIA", name: "Dow Jones", what: "30 large, well-known US companies." },
  {
    symbol: "IWM",
    name: "Small companies",
    what: "About 2,000 smaller US companies (the Russell 2000).",
  },
];

/** Crypto trades around the clock, every day. */
export const OVERNIGHT_CRYPTO: readonly { pair: string; name: string }[] = [
  { pair: "BTC/USD", name: "Bitcoin" },
  { pair: "ETH/USD", name: "Ether" },
];

const localFmt = new Map<string, Intl.DateTimeFormat>();
function localClock(ms: number, tz: string): { minutes: number; weekday: number } {
  let f = localFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      weekday: "short",
    });
    localFmt.set(tz, f);
  }
  const p: Record<string, string> = {};
  for (const part of f.formatToParts(new Date(ms))) p[part.type] = part.value;
  return {
    minutes: Number(p.hour) * 60 + Number(p.minute),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday!),
  };
}

/** Is that market's exchange trading right now (weekdays, regular hours, holidays ignored)? */
export function exchangeOpen(
  m: Pick<WorldMarket, "tz" | "open" | "close">,
  nowMs: number,
): boolean {
  const c = localClock(nowMs, m.tz);
  if (c.weekday === 0 || c.weekday === 6) return false;
  const [oh, om] = m.open.split(":").map(Number) as [number, number];
  const [ch, cm] = m.close.split(":").map(Number) as [number, number];
  return c.minutes >= oh * 60 + om && c.minutes < ch * 60 + cm;
}

/** An exchange's hours in New York time, e.g. "7 PM – 1:30 AM". */
export function hoursInNewYork(
  m: Pick<WorldMarket, "tz" | "open" | "close">,
  date: string,
): string {
  const at = (hhmm: string) => {
    // Find the instant that is `hhmm` in the market's zone on `date`, by stepping from a UTC guess.
    const [h, mi] = hhmm.split(":").map(Number) as [number, number];
    let ms = Date.UTC(
      Number(date.slice(0, 4)),
      Number(date.slice(5, 7)) - 1,
      Number(date.slice(8, 10)),
      h,
      mi,
    );
    for (let i = 0; i < 2; i++) {
      const c = localClock(ms, m.tz);
      let diff = c.minutes - (h * 60 + mi);
      if (diff > 720) diff -= 1440;
      if (diff < -720) diff += 1440;
      ms -= diff * 60_000;
    }
    return clockText(nyClock(ms).minutes);
  };
  return `${at(m.open)} – ${at(m.close)}`;
}

function clockText(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24;
  const mi = Math.round(minutes % 60);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mi ? `:${String(mi).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}

// ---------------------------------------------------------------- your stocks

export interface GapRow {
  symbol: string;
  quote: OvernightQuote;
  /** Shares you own across accounts (0 if it's only on a list). */
  shares: number;
  /** What the overnight move does to what you own, in dollars. */
  dollarChange: number | null;
  /** Why it's here: "Own it", "My stocks", "Desk". */
  tags: string[];
  size: "big" | "notable" | "small" | "none";
}

/** 3% or more is a big gap; 1% is worth a look. */
export const BIG_GAP = 0.03;
export const NOTABLE_GAP = 0.01;

export function gapSize(change: number | null): GapRow["size"] {
  if (change == null) return "none";
  const a = Math.abs(change);
  return a >= BIG_GAP ? "big" : a >= NOTABLE_GAP ? "notable" : "small";
}

/** Your stocks, biggest overnight move first, with the dollar effect on what you own. */
export function gapPreview(
  quotes: ReadonlyMap<string, OvernightQuote>,
  mine: readonly { symbol: string; shares: number; tags: string[] }[],
): GapRow[] {
  const rows: GapRow[] = [];
  for (const m of mine) {
    const q = quotes.get(m.symbol);
    if (!q) continue;
    rows.push({
      symbol: m.symbol,
      quote: q,
      shares: m.shares,
      tags: m.tags,
      dollarChange:
        q.price != null && m.shares
          ? Math.round((q.price - q.refClose) * m.shares * 100) / 100
          : null,
      size: gapSize(q.change),
    });
  }
  return rows.sort(
    (a, b) =>
      Math.abs(b.quote.change ?? 0) - Math.abs(a.quote.change ?? 0) ||
      a.symbol.localeCompare(b.symbol),
  );
}

// ---------------------------------------------------------------- the story

export function pctText(x: number, digits = 1): string {
  return `${(x * 100).toFixed(digits)}%`;
}

function signed(x: number): string {
  return `${x >= 0 ? "up" : "down"} ${pctText(Math.abs(x))}`;
}

/** "a little higher", "clearly lower", "about flat". */
export function leaning(change: number): string {
  const a = Math.abs(change);
  if (a < 0.0025) return "about where it closed";
  const dir = change > 0 ? "higher" : "lower";
  return a < 0.0075 ? `a little ${dir}` : a < 0.015 ? dir : `sharply ${dir}`;
}

export interface StoryInput {
  stage: OvernightStage;
  spy: OvernightQuote | null;
  world: readonly { region: WorldRegion; change: number | null }[];
  crypto: readonly { name: string; change: number | null }[];
  earnings: readonly { symbol: string; change: number | null }[];
  mineBig: readonly { symbol: string; change: number | null }[];
}

/** Three or four plain sentences: the overnight in a nutshell. */
export function overnightStory(s: StoryInput): string[] {
  const out: string[] = [];
  const spy = s.spy;
  if (spy?.change != null && !spy.thin) {
    if (s.stage === "open")
      out.push(
        `The S&P 500 fund (SPY) opened ${signed(spy.change)} from yesterday's close, ${leaning(spy.change)}.`,
      );
    else
      out.push(
        `Before the bell, the S&P 500 fund (SPY) is ${signed(spy.change)}, so stocks look set to open ${leaning(spy.change)}.`,
      );
  } else if (s.stage === "overnight") {
    out.push(
      "US stocks are quiet overnight; the first real hint of the open comes when pre-market trading starts at 4 AM New York time.",
    );
  }

  for (const region of ["Asia", "Europe"] as const) {
    const ch = s.world.filter((w) => w.region === region && w.change != null).map((w) => w.change!);
    if (!ch.length) continue;
    const up = ch.filter((c) => c > 0.002).length;
    const down = ch.filter((c) => c < -0.002).length;
    const avg = ch.reduce((a, b) => a + b, 0) / ch.length;
    const mood =
      up === ch.length
        ? "all up"
        : down === ch.length
          ? "all down"
          : up > down
            ? "mostly up"
            : down > up
              ? "mostly down"
              : "mixed";
    out.push(
      `${region}'s markets were ${mood} (${Math.abs(avg) < 0.0005 ? "about flat on average" : `average ${signed(avg)}`}).`,
    );
  }

  const btc = s.crypto.find((c) => c.change != null);
  if (btc && btc.change != null)
    out.push(
      Math.abs(btc.change) < 0.005
        ? `${btc.name} is about flat since the US close.`
        : `${btc.name} is ${signed(btc.change)} since the US close.`,
    );

  const reported = s.earnings.filter((e) => e.change != null);
  if (s.earnings.length) {
    const biggest = [...reported].sort((a, b) => Math.abs(b.change!) - Math.abs(a.change!))[0];
    out.push(
      `${s.earnings.length} big ${s.earnings.length === 1 ? "company" : "companies"} reported earnings while the market was shut` +
        (biggest && Math.abs(biggest.change!) >= 0.01
          ? `; ${biggest.symbol} moved most (${signed(biggest.change!)}).`
          : "."),
    );
  }

  if (s.mineBig.length) {
    const names = s.mineBig
      .slice(0, 3)
      .map((m) => `${m.symbol} (${signed(m.change ?? 0)})`)
      .join(", ");
    out.push(
      `Of your stocks, ${names} ${s.mineBig.length === 1 ? "is" : "are"} set to open far from yesterday's close.`,
    );
  }
  return out;
}
