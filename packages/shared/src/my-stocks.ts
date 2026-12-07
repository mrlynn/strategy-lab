/** A ticker on the "My stocks" list: something you own or are watching. */

export const MY_STOCK_STATUSES = [
  "checking",
  "downloading",
  "ready",
  "not-found",
  "failed",
] as const;
export type MyStockStatus = (typeof MY_STOCK_STATUSES)[number];

export interface MyStock {
  symbol: string;
  status: MyStockStatus;
  /** Company or fund name, from Alpaca. */
  name?: string;
  /** Exchange it trades on, e.g. NASDAQ. */
  exchange?: string;
  /** Why it's not-found or failed, in plain words. */
  message?: string;
  addedAt: Date;
  updatedAt: Date;
  /** Stored price history, once downloaded. */
  firstDate?: string;
  lastDate?: string;
  bars?: number;
  /** A long-term holding: daily rule signals for it are shown as information only. */
  longTerm?: boolean;
}

/**
 * Normalises what someone typed into a list of tickers. Accepts commas,
 * spaces or new lines, and strips a leading "$". Returns the clean tickers and
 * anything that can't be a US ticker.
 */
export function parseTickers(input: string): { symbols: string[]; invalid: string[] } {
  const symbols: string[] = [];
  const invalid: string[] = [];
  for (const raw of input.split(/[\s,;]+/)) {
    const t = raw.trim().replace(/^\$/, "").toUpperCase();
    if (!t) continue;
    // US tickers: letters, sometimes a class suffix like BRK.B (Alpaca also accepts BRK/B).
    const norm = t.replace("/", ".");
    if (/^[A-Z]{1,5}(\.[A-Z]{1,2})?$/.test(norm)) {
      if (!symbols.includes(norm)) symbols.push(norm);
    } else if (!invalid.includes(raw.trim())) invalid.push(raw.trim());
  }
  return { symbols, invalid };
}
