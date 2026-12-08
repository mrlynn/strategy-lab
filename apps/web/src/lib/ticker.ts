import "server-only";
import { getTickerSettings } from "@strategy-lab/db";
import { TICKER_PX_PER_SEC, type TickerSettings } from "@strategy-lab/shared";
import { getDb } from "./db";
import { latestPrices } from "./holdings";

export interface TickerItem {
  symbol: string;
  /** Last close as traded, null while its prices are still downloading. */
  close: number | null;
  /** Change from the day before (split-adjusted), e.g. 0.012 = +1.2%. */
  dayChange: number | null;
  date: string | null;
}

export interface TickerStripData {
  items: TickerItem[];
  /** The newest trading day among the prices shown. */
  asOf: string | null;
  pxPerSec: number;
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
  const prices = await latestPrices(settings.symbols).catch(() => new Map());
  const items: TickerItem[] = settings.symbols.map((symbol) => {
    const p = prices.get(symbol);
    return {
      symbol,
      close: p?.close ?? null,
      dayChange: p?.dayChange ?? null,
      date: p?.date ?? null,
    };
  });
  const dates = items.map((i) => i.date).filter((d): d is string => d != null);
  return {
    items,
    asOf: dates.length ? dates.sort().at(-1)! : null,
    pxPerSec: TICKER_PX_PER_SEC[settings.speed],
  };
}
