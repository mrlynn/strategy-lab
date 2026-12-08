import type { Db } from "mongodb";
import { listPoliticianTrades, loadBars, loadCorporateActions } from "@strategy-lab/db";
import {
  adjustBars,
  simulateCopyTrades,
  type AdjustedSeries,
  type CopyResult,
} from "@strategy-lab/engine";
import type { CopyTradeSettings } from "@strategy-lab/shared";
import { nyClock } from "../schedule";

/** Runs a "copy their trades" pot share from the pot's start date to the latest close. */
export async function runCopySleeve(
  db: Db,
  copy: CopyTradeSettings,
  capital: number,
  startDate: string,
  now: Date,
): Promise<CopyResult | null> {
  const trades = (
    await listPoliticianTrades(db, {
      memberKeys: copy.members.map((m) => m.memberKey),
      copyableOnly: true,
      types: ["buy", "sell", "partial-sell"],
    })
  ).filter((t) => copy.includeFamily !== false || t.owner === "self" || t.owner === "joint");
  const symbols = [...new Set([...trades.map((t) => t.symbol!), "SPY"])];
  const to = nyClock(now).date;
  const [bars, actions] = await Promise.all([
    loadBars(db, symbols, { to }, now),
    loadCorporateActions(db, symbols, now),
  ]);
  const series = new Map<string, AdjustedSeries>();
  for (const s of symbols)
    if ((bars[s]?.length ?? 0) >= 2) series.set(s, adjustBars(s, bars[s]!, actions));
  const spy = series.get("SPY");
  if (!spy || (spy.dates.at(-1) ?? "") < startDate) return null;
  return simulateCopyTrades({
    trades: trades.map((t) => ({ ...t, symbol: t.symbol! })),
    series,
    benchmark: spy,
    start: startDate,
    capital,
    perBuy: copy.perBuy,
  });
}
