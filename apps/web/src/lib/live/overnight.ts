import "server-only";
import { getDesk, listHoldings, listMyStocks } from "@strategy-lab/db";
import {
  OVERNIGHT_CRYPTO,
  US_PREVIEW,
  WORLD_MARKETS,
  earningsSentence,
  exchangeOpen,
  gapPreview,
  hoursInNewYork,
  nyClock,
  nyTimeToMs,
  overnightEarnings,
  overnightMovers,
  overnightQuote,
  overnightStory,
  overnightWindow,
  sp500Members,
  surprise,
  REVENUE_INLINE_BAND,
  type EarningsResult,
  type ExtBar,
  type GapRow,
  type MarketPhase,
  type OvernightQuote,
  type OvernightStage,
  type OvernightWindow,
  type Surprise,
  type TradingDay,
  type WorldMarket,
} from "@strategy-lab/shared";
import { getDb } from "@/lib/db";
import {
  alpacaKeys,
  fetchBars,
  fetchCryptoBars,
  fetchFullSnapshots,
  fetchNews,
  type AlpacaBar,
  type AlpacaKeys,
  type FullSnapshot,
} from "./alpaca";
import { fetchEarningsCalendar, finnhubKey } from "./finnhub";

/**
 * Everything the Overnight page shows, gathered from free sources:
 * - Alpaca: 30-minute candles from every US exchange (the free plan allows
 *   anything older than 15 minutes), live trades from IEX for the last few
 *   minutes, crypto, and news headlines.
 * - Finnhub (free key): the earnings calendar with results and forecasts.
 */

export interface NewsBit {
  headline: string;
  url: string;
  source: string;
  at: number;
}

export interface OvernightRow extends OvernightQuote {
  name?: string;
  news?: NewsBit | null;
  /** The company reported earnings while the market was shut. */
  reported?: boolean;
}

export interface EarningsRow extends EarningsResult {
  name?: string;
  quarter?: number;
  year?: number;
  eps: { verdict: Surprise; pct: number | null };
  revenue: { verdict: Surprise; pct: number | null };
  change: number | null;
  thin: boolean;
  sentence: string;
  mine: boolean;
}

export interface WorldRow {
  market: WorldMarket;
  quote: OvernightQuote | null;
  openNow: boolean;
  hoursNy: string;
}

export interface UsRow {
  symbol: string;
  name: string;
  what: string;
  quote: OvernightQuote | null;
}

export interface CryptoRow {
  pair: string;
  name: string;
  price: number | null;
  /** Since the US stock market's close. */
  change: number | null;
  change24h: number | null;
  points: number[];
}

export interface MineRow extends GapRow {
  name?: string;
  news?: NewsBit | null;
}

export interface OvernightPayload {
  stage: OvernightStage;
  phase: MarketPhase;
  refDay: TradingDay;
  nextDay: TradingDay;
  refCloseAt: number;
  afterEndAt: number;
  preStartAt: number;
  nextOpenAt: number;
  asOf: number;
  /** Candles from all exchanges reach up to here (15 minutes behind). */
  delayedTo: number;
  story: string[];
  us: UsRow[];
  world: WorldRow[];
  crypto: CryptoRow[];
  movers: { up: OvernightRow[]; down: OvernightRow[] };
  earnings: EarningsRow[];
  /** Smaller companies outside the S&P 500 and your lists that also reported. */
  earningsOther: number;
  earningsSource: "finnhub" | "no-key" | "error";
  mine: MineRow[];
  problems: string[];
  noKeys?: boolean;
}

const NAMES = new Map<string, string>(sp500Members().map((m) => [m.symbol, m.name]));
const SP500 = new Set(NAMES.keys());
const VALID = /^[A-Z][A-Z0-9.-]{0,9}$/;
/** The free plan won't serve all-exchange data newer than 15 minutes; a minute of margin. */
const SIP_DELAY = 16 * 60_000;

const cache = new Map<string, { at: number; data: OvernightPayload }>();
const earningsCache = new Map<string, { at: number; rows: EarningsResult[] }>();

function log(e: unknown, what: string, problems: string[], plain: string) {
  console.warn(`[overnight] ${what}:`, e instanceof Error ? e.message : e);
  problems.push(plain);
}

interface Mine {
  symbol: string;
  shares: number;
  tags: string[];
  name?: string;
}

async function myStocks(): Promise<Mine[]> {
  const db = getDb();
  const [mine, holdings, desk] = await Promise.all([
    listMyStocks(db).catch(() => []),
    listHoldings(db).catch(() => []),
    getDesk(db).catch(() => null),
  ]);
  const map = new Map<string, Mine>();
  const add = (symbol: string, tag: string, shares = 0, name?: string) => {
    if (!VALID.test(symbol)) return;
    const m = map.get(symbol) ?? { symbol, shares: 0, tags: [] };
    m.shares += shares;
    if (!m.tags.includes(tag)) m.tags.push(tag);
    if (name && !m.name) m.name = name;
    map.set(symbol, m);
  };
  for (const h of holdings) add(h.symbol, "Own it", h.shares);
  for (const s of mine) add(s.symbol, "My stocks", 0, s.name);
  for (const s of desk?.watch ?? []) add(s, "Desk");
  return [...map.values()].slice(0, 200);
}

function chunks<T>(xs: readonly T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

async function bars(
  keys: AlpacaKeys,
  symbols: readonly string[],
  timeframe: string,
  start: Date,
  end: Date,
): Promise<Record<string, AlpacaBar[]>> {
  const out: Record<string, AlpacaBar[]> = {};
  for (const part of chunks(symbols, 200))
    Object.assign(out, await fetchBars(keys, part, timeframe, start, end, "sip"));
  return out;
}

/** The regular-session close on the reference day, from every exchange (official close). */
async function refCloses(
  keys: AlpacaKeys,
  symbols: readonly string[],
  win: OvernightWindow,
  snaps: Record<string, FullSnapshot>,
  problems: string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    const got = await bars(
      keys,
      symbols,
      "1Day",
      new Date(nyTimeToMs(win.refDay.date, "00:00")),
      new Date(Math.min(nyTimeToMs(win.refDay.date, "23:59"), Date.now() - SIP_DELAY)),
    );
    for (const [s, list] of Object.entries(got)) {
      const b = list.find((x) => nyClock(Date.parse(x.t)).date === win.refDay.date);
      if (b?.c && b.c > 0) out.set(s, b.c);
    }
  } catch (e) {
    log(
      e,
      "reference closes",
      problems,
      "yesterday's closing prices (using the one-exchange feed)",
    );
  }
  // Fill gaps (for example in the first 15 minutes after the close) from the live snapshot.
  for (const s of symbols) {
    if (out.has(s)) continue;
    const snap = snaps[s];
    for (const b of [snap?.dailyBar, snap?.prevDailyBar])
      if (b?.c && b.c > 0 && nyClock(Date.parse(b.t)).date === win.refDay.date) {
        out.set(s, b.c);
        break;
      }
  }
  return out;
}

async function loadEarnings(
  win: OvernightWindow,
  problems: string[],
): Promise<{ rows: EarningsResult[] | null; source: OvernightPayload["earningsSource"] }> {
  const key = finnhubKey();
  if (!key) return { rows: null, source: "no-key" };
  const k = `${win.refDay.date}|${win.nextDay.date}`;
  const hit = earningsCache.get(k);
  if (hit && Date.now() - hit.at < 15 * 60_000) return { rows: hit.rows, source: "finnhub" };
  try {
    const raw = await fetchEarningsCalendar(key, win.refDay.date, win.nextDay.date);
    const rows: EarningsResult[] = raw
      .filter((r) => r.symbol && r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date))
      .map((r) => ({
        symbol: r.symbol!.toUpperCase(),
        date: r.date!,
        hour: r.hour ?? "",
        epsActual: r.epsActual ?? null,
        epsEstimate: r.epsEstimate ?? null,
        revenueActual: r.revenueActual ?? null,
        revenueEstimate: r.revenueEstimate ?? null,
        ...(r.quarter ? { quarter: r.quarter } : {}),
        ...(r.year ? { year: r.year } : {}),
      }));
    earningsCache.set(k, { at: Date.now(), rows });
    return { rows, source: "finnhub" };
  } catch (e) {
    log(e, "earnings", problems, "the earnings calendar (Finnhub)");
    if (hit) return { rows: hit.rows, source: "finnhub" };
    return { rows: null, source: "error" };
  }
}

async function loadCrypto(
  keys: AlpacaKeys,
  win: OvernightWindow,
  now: number,
  problems: string[],
): Promise<CryptoRow[]> {
  const pairs = OVERNIGHT_CRYPTO.map((c) => c.pair);
  const start = Math.min(win.refCloseAt, now - 24 * 3_600_000) - 60 * 60_000;
  let got: Record<string, AlpacaBar[]> = {};
  try {
    got = await fetchCryptoBars(keys, pairs, "30Min", new Date(start));
  } catch (e) {
    log(e, "crypto", problems, "Bitcoin and Ether prices");
  }
  return OVERNIGHT_CRYPTO.map(({ pair, name }) => {
    const list = (got[pair] ?? []).map((b) => ({ t: Date.parse(b.t), c: b.c }));
    const last = list.at(-1)?.c ?? null;
    const atClose = [...list].reverse().find((b) => b.t + 30 * 60_000 <= win.refCloseAt)?.c ?? null;
    const dayAgo = [...list].reverse().find((b) => b.t <= now - 24 * 3_600_000)?.c ?? null;
    return {
      pair,
      name,
      price: last,
      change: last && atClose ? last / atClose - 1 : null,
      change24h: last && dayAgo ? last / dayAgo - 1 : null,
      points: [
        ...(atClose ? [atClose] : []),
        ...list.filter((b) => b.t >= win.refCloseAt).map((b) => b.c),
      ],
    };
  });
}

/** The newest headline per symbol since shortly before the close. */
async function headlines(
  keys: AlpacaKeys,
  symbols: readonly string[],
  since: number,
  problems: string[],
): Promise<Map<string, NewsBit>> {
  const out = new Map<string, NewsBit>();
  for (const part of chunks(symbols, 25)) {
    try {
      const items = await fetchNews(keys, part, new Date(since), 50);
      const want = new Set(part);
      for (const n of items) {
        const at = Date.parse(n.created_at);
        // A story tagged with many tickers is usually a market wrap; prefer focused ones.
        const focused = n.symbols.length <= 3;
        for (const s of n.symbols) {
          if (!want.has(s)) continue;
          const had = out.get(s);
          if (!had || (focused && had.source === "_wide"))
            out.set(s, {
              headline: n.headline,
              url: n.url,
              source: focused ? n.source : "_wide",
              at,
            });
        }
      }
    } catch (e) {
      log(e, "news", problems, "news headlines");
      break;
    }
  }
  for (const [s, n] of out) if (n.source === "_wide") out.set(s, { ...n, source: "" });
  return out;
}

export async function loadOvernight(now = Date.now()): Promise<OvernightPayload> {
  const win = overnightWindow(now, null);
  const fresh = win.stage === "overnight" ? 5 * 60_000 : 60_000;
  const cached = cache.get("all");
  if (cached && now - cached.at < fresh) return cached.data;

  const problems: string[] = [];
  const delayedTo = Math.min(now - SIP_DELAY, win.nextOpenAt);
  const base: OvernightPayload = {
    stage: win.stage,
    phase: win.phase,
    refDay: win.refDay,
    nextDay: win.nextDay,
    refCloseAt: win.refCloseAt,
    afterEndAt: win.afterEndAt,
    preStartAt: win.preStartAt,
    nextOpenAt: win.nextOpenAt,
    asOf: now,
    delayedTo,
    story: [],
    us: US_PREVIEW.map((u) => ({ ...u, quote: null })),
    world: WORLD_MARKETS.map((m) => ({
      market: m,
      quote: null,
      openNow: exchangeOpen(m, now),
      hoursNy: hoursInNewYork(m, win.nextDay.date),
    })),
    crypto: [],
    movers: { up: [], down: [] },
    earnings: [],
    earningsOther: 0,
    earningsSource: "no-key",
    mine: [],
    problems,
  };
  const keys = alpacaKeys();
  if (!keys) return { ...base, noKeys: true };

  const mine = await myStocks();
  const symbols = [
    ...new Set([
      ...US_PREVIEW.map((u) => u.symbol),
      ...WORLD_MARKETS.map((m) => m.symbol),
      ...mine.map((m) => m.symbol),
      ...SP500,
    ]),
  ];

  // Live (IEX) trades cover the last 15 minutes the delayed candles can't.
  let snaps: Record<string, FullSnapshot> = {};
  try {
    snaps = await fetchFullSnapshots(keys, symbols);
  } catch (e) {
    log(e, "snapshots", problems, "live prices");
  }

  const [closes, ext, todays, earningsRes, crypto] = await Promise.all([
    refCloses(keys, symbols, win, snaps, problems),
    delayedTo > win.refCloseAt
      ? bars(keys, symbols, "30Min", new Date(win.refCloseAt), new Date(delayedTo)).catch((e) => {
          log(e, "extended-hours candles", problems, "after-hours and pre-market prices");
          return {} as Record<string, AlpacaBar[]>;
        })
      : Promise.resolve({} as Record<string, AlpacaBar[]>),
    win.stage === "open" && now - SIP_DELAY > win.nextOpenAt
      ? bars(
          keys,
          symbols,
          "1Day",
          new Date(nyTimeToMs(win.nextDay.date, "00:00")),
          new Date(now - SIP_DELAY),
        ).catch(() => ({}) as Record<string, AlpacaBar[]>)
      : Promise.resolve({} as Record<string, AlpacaBar[]>),
    loadEarnings(win, problems),
    loadCrypto(keys, win, now, problems),
  ]);

  const quotes = new Map<string, OvernightQuote>();
  for (const s of symbols) {
    const snap = snaps[s];
    const extBars: ExtBar[] = (ext[s] ?? []).map((b) => ({ t: Date.parse(b.t), c: b.c, v: b.v }));
    const trade = snap?.latestTrade;
    const todayBar = (todays[s] ?? []).find(
      (b) => nyClock(Date.parse(b.t)).date === win.nextDay.date,
    );
    const snapOpen =
      snap?.dailyBar && nyClock(Date.parse(snap.dailyBar.t)).date === win.nextDay.date
        ? snap.dailyBar.o
        : null;
    const q = overnightQuote(
      {
        symbol: s,
        refClose: closes.get(s) ?? null,
        bars: extBars,
        live: trade?.p ? { price: trade.p, t: Date.parse(trade.t) } : null,
        open: todayBar?.o ?? snapOpen,
      },
      win,
    );
    if (q) quotes.set(s, q);
  }

  // Earnings while the market was shut, for big companies and yours.
  const mineSet = new Set(mine.map((m) => m.symbol));
  const nameOf = (s: string) => NAMES.get(s) ?? mine.find((m) => m.symbol === s)?.name;
  let earnings: EarningsRow[] = [];
  let earningsOther = 0;
  if (earningsRes.rows) {
    const shut = overnightEarnings(earningsRes.rows, win);
    for (const e of shut) {
      if (!SP500.has(e.symbol) && !mineSet.has(e.symbol)) {
        earningsOther++;
        continue;
      }
      const q = quotes.get(e.symbol);
      const change = q?.change ?? null;
      earnings.push({
        ...e,
        ...(nameOf(e.symbol) ? { name: nameOf(e.symbol)! } : {}),
        eps: surprise(e.epsActual, e.epsEstimate),
        revenue: surprise(e.revenueActual, e.revenueEstimate, REVENUE_INLINE_BAND),
        change,
        thin: q?.thin ?? true,
        sentence: earningsSentence(e, change),
        mine: mineSet.has(e.symbol),
      });
    }
    earnings = earnings.sort(
      (a, b) =>
        Number(b.mine) - Number(a.mine) ||
        Number(a.epsActual == null) - Number(b.epsActual == null) ||
        Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0) ||
        a.symbol.localeCompare(b.symbol),
    );
  }
  const reported = new Set(earnings.map((e) => e.symbol));

  // Movers in the S&P 500, plus your own stocks.
  const pool = [...quotes.values()].filter((q) => SP500.has(q.symbol) || mineSet.has(q.symbol));
  const rawMovers = overnightMovers(pool, { limit: 10 });
  const gaps = gapPreview(quotes, mine);

  const newsFor = [
    ...new Set([
      ...rawMovers.up.map((m) => m.symbol),
      ...rawMovers.down.map((m) => m.symbol),
      ...gaps.filter((g) => g.size === "big" || g.size === "notable").map((g) => g.symbol),
    ]),
  ].slice(0, 50);
  const news = newsFor.length
    ? await headlines(keys, newsFor, win.refCloseAt - 2 * 3_600_000, problems)
    : new Map<string, NewsBit>();

  const row = (q: OvernightQuote): OvernightRow => ({
    ...q,
    ...(nameOf(q.symbol) ? { name: nameOf(q.symbol)! } : {}),
    news: news.get(q.symbol) ?? null,
    reported: reported.has(q.symbol),
  });

  const us = US_PREVIEW.map((u) => ({ ...u, quote: quotes.get(u.symbol) ?? null }));
  const world = base.world.map((w) => ({ ...w, quote: quotes.get(w.market.symbol) ?? null }));
  const mineRows: MineRow[] = gaps.map((g) => ({
    ...g,
    ...(nameOf(g.symbol) ? { name: nameOf(g.symbol)! } : {}),
    news: news.get(g.symbol) ?? null,
  }));

  const story = overnightStory({
    stage: win.stage,
    spy: quotes.get("SPY") ?? null,
    world: world.map((w) => ({
      region: w.market.region,
      change: w.quote && !w.quote.thin ? w.quote.change : null,
    })),
    crypto: crypto.map((c) => ({ name: c.name, change: c.change })),
    earnings: earnings
      .filter((e) => e.epsActual != null)
      .map((e) => ({ symbol: e.symbol, change: e.thin ? null : e.change })),
    mineBig: mineRows
      .filter((g) => g.size === "big" && !g.quote.thin)
      .map((g) => ({ symbol: g.symbol, change: g.quote.change })),
  });

  const data: OvernightPayload = {
    ...base,
    story,
    us,
    world,
    crypto,
    movers: { up: rawMovers.up.map(row), down: rawMovers.down.map(row) },
    earnings,
    earningsOther,
    earningsSource: earningsRes.source,
    mine: mineRows,
    problems: [...new Set(problems)],
  };
  cache.set("all", { at: now, data });
  return data;
}
