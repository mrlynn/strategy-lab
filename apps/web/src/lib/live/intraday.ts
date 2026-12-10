import "server-only";
import {
  fallbackTradingDay,
  marketStatus,
  nyClock,
  nyTimeToMs,
  type IntradayBar,
  type MarketPhase,
  type Timeframe,
  type TradingDay,
} from "@strategy-lab/shared";
import { alpacaKeys, fetchBars, fetchFullSnapshots } from "./alpaca";

/** What the intraday chart gets from the server. */
export interface IntradayPayload {
  symbol: string;
  timeframe: Timeframe;
  bars: IntradayBar[];
  /** Close of the day before the latest day on the chart, for the dashed reference line. */
  prevClose: number | null;
  /** The trading day the market is on (or last traded). */
  session: TradingDay;
  phase: MarketPhase;
  /** Trading days drawn. */
  days: number;
  fetchedAt: number;
  noKeys?: boolean;
  error?: string;
}

const cache = new Map<string, { at: number; data: IntradayPayload }>();

function stepBack(date: string, n: number): string {
  let d = date;
  let left = n;
  for (let i = 0; i < 40 && left > 0; i++) {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - 1);
    d = t.toISOString().slice(0, 10);
    if (fallbackTradingDay(d)) left--;
  }
  return d;
}

/**
 * Minute candles for one stock over the last `days` trading days, including
 * pre-market and after-hours trading. Cached briefly so several charts on the
 * same ticker share one request; the browser adds live trades on top.
 */
export async function loadIntraday(
  symbol: string,
  timeframe: Timeframe,
  days: number,
  now = Date.now(),
): Promise<IntradayPayload> {
  const m = marketStatus(now, null);
  const base = {
    symbol,
    timeframe,
    bars: [] as IntradayBar[],
    prevClose: null,
    session: m.sessionDay,
    phase: m.phase,
    days,
    fetchedAt: now,
  };
  const keys = alpacaKeys();
  if (!keys) return { ...base, noKeys: true };

  const key = `${symbol}|${timeframe}|${days}`;
  const hit = cache.get(key);
  const ttl = m.phase === "closed" ? 10 * 60_000 : 20_000;
  if (hit && now - hit.at < ttl) return hit.data;

  const first = days > 1 ? stepBack(m.sessionDay.date, days - 1) : m.sessionDay.date;
  const start = new Date(nyTimeToMs(first, "04:00"));
  try {
    const [bars, snaps] = await Promise.all([
      fetchBars(keys, [symbol], timeframe, start),
      fetchFullSnapshots(keys, [symbol]),
    ]);
    const list = (bars[symbol] ?? [])
      .map((b) => ({ t: Date.parse(b.t), o: b.o, h: b.h, l: b.l, c: b.c, v: b.v }))
      .filter((b) => Number.isFinite(b.t));
    const snap = snaps[symbol];
    const lastDay = list.length ? nyClock(list.at(-1)!.t).date : m.sessionDay.date;
    const dailyDay = snap?.dailyBar ? nyClock(Date.parse(snap.dailyBar.t)).date : null;
    const prevClose =
      dailyDay === lastDay
        ? (snap?.prevDailyBar?.c ?? null)
        : dailyDay && dailyDay < lastDay
          ? (snap?.dailyBar?.c ?? null)
          : null;
    const data: IntradayPayload = { ...base, bars: list, prevClose };
    cache.set(key, { at: now, data });
    if (cache.size > 200) cache.delete(cache.keys().next().value!);
    return data;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (hit) return { ...hit.data, error: "Couldn't refresh just now; showing the last candles." };
    return { ...base, error: `Couldn't load minute candles from Alpaca (${msg}).` };
  }
}
