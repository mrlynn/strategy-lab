import "server-only";
import {
  getDesk,
  listHoldings,
  listMyStocks,
  loadBars,
  loadCorporateActions,
} from "@strategy-lab/db";
import {
  sp500Members,
  marketStatus,
  nyClock,
  nyTimeToMs,
  scanRow,
  sessionFraction,
  type MarketPhase,
  type ScanInput,
  type ScanRow,
} from "@strategy-lab/shared";
import { getDb } from "@/lib/db";
import { alpacaKeys, fetchBars, fetchFullSnapshots, type FullSnapshot } from "./alpaca";

export type ScanList = "sp500" | "mine";

export interface ScanPayload {
  list: ScanList;
  rows: ScanRow[];
  phase: MarketPhase;
  /** The trading day the numbers are from. */
  day: string;
  /** Share of the regular session gone, 0 to 1. */
  fraction: number;
  asOf: number;
  universe: number;
  noKeys?: boolean;
  error?: string;
}

const NAMES = new Map<string, string>(sp500Members().map((m) => [m.symbol, m.name]));

interface Baseline {
  avgVolume: Map<string, number>;
  high52: Map<string, number>;
  low52: Map<string, number>;
}
/** Per-day numbers that don't change during the day (cached by day and list). */
const baselines = new Map<string, Promise<Baseline>>();
const snapCache = new Map<string, { at: number; data: Record<string, FullSnapshot> }>();
const results = new Map<string, { at: number; data: ScanPayload }>();

async function symbolsFor(list: ScanList): Promise<string[]> {
  if (list === "sp500") return sp500Members().map((m) => m.symbol);
  const db = getDb();
  const [mine, holdings, desk] = await Promise.all([
    listMyStocks(db),
    listHoldings(db),
    getDesk(db),
  ]);
  return [
    ...new Set([
      ...desk.watch,
      ...mine.map((m) => m.symbol),
      ...holdings.map((h) => h.symbol).filter((s) => /^[A-Z][A-Z0-9.-]{0,9}$/.test(s)),
    ]),
  ].slice(0, 300);
}

/**
 * The yardsticks: average daily volume on the same free feed over the last
 * four weeks (so IEX volume is compared with IEX volume), and the past year's
 * high and low from stored daily prices, with splits taken out.
 */
async function buildBaseline(symbols: string[], today: string): Promise<Baseline> {
  const keys = alpacaKeys()!;
  const avgVolume = new Map<string, number>();
  const start = new Date(nyTimeToMs(today, "00:00") - 40 * 86_400_000);
  const end = new Date(nyTimeToMs(today, "00:00") - 1);
  try {
    for (let i = 0; i < symbols.length; i += 200) {
      const bars = await fetchBars(keys, symbols.slice(i, i + 200), "1Day", start, end);
      for (const [s, list] of Object.entries(bars)) {
        const last = list.slice(-20);
        if (last.length >= 5) avgVolume.set(s, last.reduce((a, b) => a + b.v, 0) / last.length);
      }
    }
  } catch (e) {
    console.warn("[scanner] average volume failed:", e instanceof Error ? e.message : e);
  }

  const high52 = new Map<string, number>();
  const low52 = new Map<string, number>();
  try {
    const db = getDb();
    const now = new Date();
    const from = new Date(nyTimeToMs(today, "12:00") - 365 * 86_400_000).toISOString().slice(0, 10);
    const [bars, actions] = await Promise.all([
      loadBars(db, symbols, { from, to: today }, now),
      loadCorporateActions(db, symbols, now),
    ]);
    for (const s of symbols) {
      const splits = actions.filter((a) => a.symbol === s && a.type === "split" && a.ratio);
      let hi = -Infinity;
      let lo = Infinity;
      for (const b of bars[s] ?? []) {
        if (b.date >= today) continue;
        // Prices before a later split are divided by it, the way charts show them.
        let f = 1;
        for (const a of splits) if (a.exDate > b.date) f *= a.ratio!;
        hi = Math.max(hi, b.h / f);
        lo = Math.min(lo, b.l / f);
      }
      if (Number.isFinite(hi)) high52.set(s, hi);
      if (Number.isFinite(lo)) low52.set(s, lo);
    }
  } catch (e) {
    console.warn("[scanner] 52-week range failed:", e instanceof Error ? e.message : e);
  }
  return { avgVolume, high52, low52 };
}

function baselineFor(list: ScanList, symbols: string[], today: string): Promise<Baseline> {
  const key = `${list}|${today}|${symbols.length}`;
  let p = baselines.get(key);
  if (!p) {
    p = buildBaseline(symbols, today);
    baselines.set(key, p);
    p.catch(() => baselines.delete(key));
    for (const k of baselines.keys()) if (!k.includes(today)) baselines.delete(k);
  }
  return p;
}

/**
 * Scanner rows for a list of stocks. Prices refresh at most every 30 seconds
 * (every 10 minutes when the market is closed), whoever asks.
 */
export async function scan(list: ScanList, now = Date.now()): Promise<ScanPayload> {
  const m = marketStatus(now, null);
  const day = m.sessionDay;
  const fresh = m.phase === "closed" ? 10 * 60_000 : 30_000;
  const cached = results.get(list);
  if (cached && now - cached.at < fresh) return cached.data;

  const base: ScanPayload = {
    list,
    rows: [],
    phase: m.phase,
    day: day.date,
    fraction: m.phase === "pre" ? 0 : sessionFraction(now, day),
    asOf: now,
    universe: 0,
  };
  if (!alpacaKeys()) return { ...base, noKeys: true };
  const symbols = await symbolsFor(list);
  base.universe = symbols.length;
  if (!symbols.length) return base;

  try {
    let snaps = snapCache.get(list);
    if (!snaps || now - snaps.at >= fresh) {
      snaps = { at: now, data: await fetchFullSnapshots(alpacaKeys()!, symbols) };
      snapCache.set(list, snaps);
    }
    const yard = await baselineFor(list, symbols, day.date);
    const rows: ScanRow[] = [];
    for (const s of symbols) {
      const snap = snaps.data[s];
      const input = toInput(s, snap, yard, day.date, m.phase);
      if (input) rows.push(scanRow(input, base.fraction));
    }
    const data = { ...base, rows };
    results.set(list, { at: now, data });
    return data;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (cached)
      return { ...cached.data, error: "Couldn't refresh just now; showing the last scan." };
    return { ...base, error: `Couldn't reach Alpaca for prices (${msg}).` };
  }
}

/** One snapshot to scanner facts, handling "before the bell" and "market closed". */
function toInput(
  symbol: string,
  snap: FullSnapshot | undefined,
  yard: Baseline,
  sessionDate: string,
  phase: MarketPhase,
): ScanInput | null {
  const daily = snap?.dailyBar;
  if (!daily || !(daily.c > 0)) return null;
  const dailyDate = nyClock(Date.parse(daily.t)).date;
  const trade = snap?.latestTrade?.p && snap.latestTrade.p > 0 ? snap.latestTrade.p : null;
  const common = {
    symbol,
    ...(NAMES.get(symbol) ? { name: NAMES.get(symbol)! } : {}),
    avgVolume: yard.avgVolume.get(symbol) ?? null,
    high52: yard.high52.get(symbol) ?? null,
    low52: yard.low52.get(symbol) ?? null,
  };
  if (phase === "pre" && dailyDate < sessionDate) {
    // Before the bell: the "gap" is the pre-market price against last night's close.
    const price = trade ?? daily.c;
    return {
      ...common,
      price,
      prevClose: daily.c,
      open: trade,
      dayHigh: null,
      dayLow: null,
      volume: 0,
      vwap: null,
    };
  }
  const prev = snap?.prevDailyBar?.c;
  if (!prev || !(prev > 0)) return null;
  // During the session the latest trade is the price; after the close it's the day's close.
  const price = phase === "open" && trade ? trade : daily.c;
  return {
    ...common,
    price,
    prevClose: prev,
    open: daily.o > 0 ? daily.o : null,
    dayHigh: daily.h,
    dayLow: daily.l,
    volume: daily.v,
    vwap: daily.vw ?? null,
  };
}
