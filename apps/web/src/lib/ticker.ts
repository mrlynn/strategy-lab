import "server-only";
import { getTickerSettings } from "@strategy-lab/db";
import {
  TICKER_PX_PER_SEC,
  quoteFromClose,
  type LiveQuote,
  type TickerSettings,
} from "@strategy-lab/shared";
import { getDb } from "./db";
import { latestPrices } from "./holdings";
import { alpacaKeys } from "./live/alpaca";
import { finnhubKey } from "./live/finnhub";

export interface TickerStripData {
  symbols: string[];
  /** Last stored closes; live prices replace them in the browser. */
  initial: LiveQuote[];
  /** The newest trading day among the stored prices. */
  asOf: string | null;
  pxPerSec: number;
  /** Live prices are on and there's a key to get them with. */
  live: boolean;
  flash: boolean;
  chart: boolean;
  /** No Alpaca or Finnhub key in .env.local, so live prices can't work. */
  noKeys: boolean;
}

/** What the strip across the top of every page shows, or null when it's switched off. */
export async function loadTickerStrip(): Promise<TickerStripData | null> {
  let settings: TickerSettings;
  try {
    settings = await getTickerSettings(getDb());
  } catch {
    return null; // No database yet: the page still renders.
  }
  if (!settings.enabled || !settings.symbols.length) return null;
  const prices = await latestPrices(settings.symbols).catch(
    () => new Map<string, { close: number; date: string; dayChange: number | null }>(),
  );
  const initial: LiveQuote[] = [];
  for (const s of settings.symbols) {
    const p = prices.get(s);
    if (p) initial.push(quoteFromClose(s, p));
  }
  const dates = initial.map((q) => q.day).sort();
  return {
    symbols: settings.symbols,
    initial,
    asOf: dates.at(-1) ?? null,
    pxPerSec: TICKER_PX_PER_SEC[settings.speed],
    live: settings.live && Boolean(alpacaKeys() || finnhubKey()),
    noKeys: !(alpacaKeys() || finnhubKey()),
    flash: settings.flash,
    chart: settings.chart,
  };
}
