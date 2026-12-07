import type { Db } from "mongodb";
import {
  dataSnapshotsCollection,
  deleteIncompleteBars,
  insertMissingBars,
  upsertCorporateActions,
} from "@strategy-lab/db";
import type { AlpacaClient } from "./alpaca";
import { DAY_COMPLETE_MINUTES, nyClock } from "../schedule";
import { qualityWarnings } from "./quality";

export const ALPACA_HISTORY_START = "2016-01-01";

export interface IngestReport {
  from: string;
  to: string;
  symbols: { symbol: string; fetched: number; inserted: number; first?: string; last?: string }[];
  barsInserted: number;
  actionsInserted: number;
  warnings: string[];
}

/**
 * The free plan only serves bars that ended at least 15 minutes ago, so a
 * request for "today" is capped to 20 minutes before now.
 */
export function safeEnd(to: string, now: Date): string {
  const clock = nyClock(now);
  if (to < clock.date) return to;
  // Before the close settles, today's bar is half a day: stop at yesterday.
  if (clock.minutes < DAY_COMPLETE_MINUTES) {
    return new Date(Date.parse(`${clock.date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  }
  return new Date(now.getTime() - 20 * 60_000).toISOString();
}

/**
 * Downloads raw daily bars plus splits and dividends from Alpaca and stores
 * whatever is new. Safe to rerun: bars already stored are skipped.
 */
export async function ingestBars(opts: {
  db: Db;
  alpaca: AlpacaClient;
  symbols: readonly string[];
  from: string;
  to: string;
  now?: Date;
  onProgress?: (percent: number, message: string) => Promise<void> | void;
}): Promise<IngestReport> {
  const now = opts.now ?? new Date();
  const symbols = [
    ...new Set(opts.symbols.map((s) => s.trim().toUpperCase()).filter(Boolean)),
  ].sort();
  const end = safeEnd(opts.to, now);
  const report: IngestReport = {
    from: opts.from,
    to: end.slice(0, 10),
    symbols: [],
    barsInserted: 0,
    actionsInserted: 0,
    warnings: [],
  };

  // A bar saved while its day was still trading is replaced with the finished one.
  const incomplete = await deleteIncompleteBars(opts.db, symbols);
  if (incomplete.length)
    report.warnings.push(
      `Replaced ${incomplete.length} bar(s) that were saved before their day's close: ${incomplete
        .slice(0, 5)
        .map((b) => `${b.symbol} ${b.date}`)
        .join(", ")}${incomplete.length > 5 ? ", …" : ""}.`,
    );

  await opts.onProgress?.(2, "Downloading splits and dividends");
  const actions = await opts.alpaca.corporateActions(symbols, opts.from, end.slice(0, 10));
  report.actionsInserted = await upsertCorporateActions(opts.db, actions, now);

  const chunk = 10;
  for (let k = 0; k < symbols.length; k += chunk) {
    const group = symbols.slice(k, k + chunk);
    await opts.onProgress?.(5 + (90 * k) / symbols.length, `Downloading ${group.join(", ")}`);
    const bars = await opts.alpaca.dailyBars(group, opts.from, end, "raw");
    for (const sym of group) {
      const list = bars[sym] ?? [];
      const inserted = await insertMissingBars(opts.db, sym, list, "alpaca", now);
      report.barsInserted += inserted;
      report.symbols.push({
        symbol: sym,
        fetched: list.length,
        inserted,
        first: list[0]?.date,
        last: list.at(-1)?.date,
      });
      if (!list.length)
        report.warnings.push(`${sym}: Alpaca returned no bars. Is the ticker right?`);
      report.warnings.push(...qualityWarnings(sym, list, actions));
    }
  }

  await dataSnapshotsCollection(opts.db).insertOne({
    asOf: now,
    source: "alpaca",
    symbols,
    barsInserted: report.barsInserted,
    actionsInserted: report.actionsInserted,
    warnings: report.warnings.slice(0, 200),
  });
  await opts.onProgress?.(
    100,
    `Stored ${report.barsInserted} new bars and ${report.actionsInserted} new splits/dividends`,
  );
  return report;
}
