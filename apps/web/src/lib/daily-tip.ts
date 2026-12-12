import { glossaryEntry } from "@strategy-lab/shared";

/** Reuse the reviewed explanations used by the app's glossary and tooltips. */
export const TIP_KEYS = [
  "totalReturn",
  "maxDrawdown",
  "benchmark",
  "outOfSample",
  "overfitting",
  "etf",
  "costBasis",
  "portfolioWeight",
  "paperTrading",
  "slippage",
  "stopLoss",
  "cagr",
  "winRate",
  "adjustedPrice",
  "rsu",
  "unrealizedGain",
] as const;
export const DAILY_TIP_SEEN = "strategy-lab.daily-tip.seen";

export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function dailyTip(date = new Date()) {
  const day = Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
  const key = TIP_KEYS[((day % TIP_KEYS.length) + TIP_KEYS.length) % TIP_KEYS.length]!;
  return { key, entry: glossaryEntry(key)! };
}

/** Claim before opening, so navigation and refreshes do not repeat the popup. */
export function claimDailyTip(storage: Pick<Storage, "getItem" | "setItem">, date = new Date()) {
  try {
    const day = localDay(date);
    if (storage.getItem(DAILY_TIP_SEEN) === day) return false;
    storage.setItem(DAILY_TIP_SEEN, day);
    return true;
  } catch {
    return false;
  }
}
