import {
  isTimeframe,
  type ScanRow,
  type Timeframe,
  type PulseTile,
  type CalendarItem,
} from "@strategy-lab/shared";
import type { ScanPayload } from "./live/scanner";

export const WATCH_STORAGE = "strategy-lab.market-watch.v1";
export const INDEX_FUNDS = [
  { symbol: "SPY", label: "S&P 500 fund" },
  { symbol: "QQQ", label: "Nasdaq 100 fund" },
  { symbol: "DIA", label: "Dow fund" },
  { symbol: "IWM", label: "Small-cap fund" },
] as const;
export const SECTOR_FUNDS = [
  { symbol: "XLK", name: "Technology" },
  { symbol: "XLF", name: "Financials" },
  { symbol: "XLV", name: "Health care" },
  { symbol: "XLY", name: "Consumer discretionary" },
  { symbol: "XLP", name: "Consumer staples" },
  { symbol: "XLE", name: "Energy" },
  { symbol: "XLI", name: "Industrials" },
  { symbol: "XLB", name: "Materials" },
  { symbol: "XLU", name: "Utilities" },
  { symbol: "XLRE", name: "Real estate" },
  { symbol: "XLC", name: "Communication" },
] as const;
export type WatchFilter = "movers" | "volume" | "gaps" | "highs";
export interface WatchPreferences {
  symbol: string;
  benchmark: string;
  timeframe: Timeframe;
  layout: "quiet" | "active";
  filter: WatchFilter;
  watch: string[];
  autoBriefing: boolean;
}
const symbolOk = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Z][A-Z0-9.-]{0,9}$/.test(value);
export function watchPreferences(raw: unknown, watch: string[] = []): WatchPreferences {
  const v = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    symbol: symbolOk(v.symbol) ? v.symbol : "SPY",
    benchmark: ["SPY", "QQQ", "DIA", "IWM"].includes(String(v.benchmark))
      ? String(v.benchmark)
      : "SPY",
    timeframe: isTimeframe(v.timeframe) ? v.timeframe : "5Min",
    layout: v.layout === "quiet" ? "quiet" : "active",
    filter: ["movers", "volume", "gaps", "highs"].includes(String(v.filter))
      ? (v.filter as WatchFilter)
      : "movers",
    watch: [...new Set((Array.isArray(v.watch) ? v.watch : watch).filter(symbolOk))].slice(0, 12),
    autoBriefing: v.autoBriefing === true,
  };
}
export function breadth(rows: readonly ScanRow[]) {
  const valid = rows.filter(
    (r) => Number.isFinite(r.changePct) && Number.isFinite(r.price) && r.price > 0,
  );
  return {
    total: valid.length,
    advancing: valid.filter((r) => r.changePct > 0).length,
    declining: valid.filter((r) => r.changePct < 0).length,
    unchanged: valid.filter((r) => r.changePct === 0).length,
    newHighs: valid.filter((r) => r.newHigh52).length,
    newLows: valid.filter((r) => r.newLow52).length,
    aboveVwap: valid.filter((r) => r.aboveVwap === true).length,
    withVwap: valid.filter((r) => r.aboveVwap != null).length,
  };
}
export function opportunityRows(rows: readonly ScanRow[], filter: WatchFilter): ScanRow[] {
  const selected = rows
    .filter((r) => Number.isFinite(r.changePct) && Number.isFinite(r.price) && r.price > 0)
    .filter((r) =>
      filter === "highs"
        ? r.nearDayHigh
        : filter === "volume"
          ? r.relVolume != null
          : filter === "gaps"
            ? r.gapPct != null
            : true,
    );
  return [...selected]
    .sort((a, b) => {
      const score = (r: ScanRow) =>
        filter === "volume"
          ? (r.relVolume ?? 0)
          : filter === "gaps"
            ? Math.abs(r.gapPct ?? 0)
            : Math.abs(r.changePct);
      return score(b) - score(a) || a.symbol.localeCompare(b.symbol);
    })
    .slice(0, 12);
}
/** Keep the reader's current rows in place between explicit refreshes of the ranking. */
export function stableSymbols(previous: string[], ranked: string[]) {
  const retained = previous.filter((s) => ranked.includes(s));
  return [...retained, ...ranked.filter((s) => !retained.includes(s))];
}
export interface WatchHeadline {
  id: string;
  headline: string;
  url: string;
  outlet: string;
  at: string;
  symbols: string[];
}
export interface MarketWatchData {
  fetchedAt: number;
  symbol: string;
  scan: ScanPayload | null;
  macro: PulseTile[];
  calendar: CalendarItem[];
  econRunsOut: boolean;
  headlines: WatchHeadline[];
  earningsUpdatedAt: string | null;
  problems: string[];
}
/** Coarse changes only: breadth deciles, whole-percent movers, and a new selected-stock headline. */
export function watchSignature(data: MarketWatchData) {
  const b = breadth(data.scan?.rows ?? []);
  return JSON.stringify([
    data.scan?.day,
    b.total ? Math.floor((b.advancing / b.total) * 10) : null,
    opportunityRows(data.scan?.rows ?? [], "movers")
      .slice(0, 3)
      .map((r) => [r.symbol, Math.trunc(r.changePct * 100)]),
    data.headlines.find((h) => h.symbols.includes(data.symbol))?.id,
  ]);
}

/** A scan timestamp describes a retrieval, not the freshness of every constituent trade. */
export function scanIsStale(scan: ScanPayload | null | undefined, now: number | null): boolean {
  return !!scan && now != null && now - scan.asOf > (scan.phase === "closed" ? 12 * 60000 : 90000);
}

/** Preserve dated readings through partial feed failures without showing another ticker's news. */
export function retainReadings(
  previous: MarketWatchData | null,
  next: MarketWatchData,
): MarketWatchData {
  if (!previous) return next;
  const contextFailed = next.problems.includes("Stored macro data and calendar could not refresh.");
  const newsFailed = next.problems.includes("Stored headlines could not refresh.");
  return {
    ...next,
    scan: next.scan ?? previous.scan,
    ...(contextFailed
      ? {
          macro: previous.macro,
          calendar: previous.calendar,
          econRunsOut: previous.econRunsOut,
          earningsUpdatedAt: previous.earningsUpdatedAt,
        }
      : {}),
    ...(newsFailed && previous.symbol === next.symbol ? { headlines: previous.headlines } : {}),
  };
}
