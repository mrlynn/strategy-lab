import "server-only";
import { listPoliticianTrades, type PoliticianTradeDoc } from "@strategy-lab/db";
import {
  simulateCopyTrades,
  singleTradeWhatIf,
  type AdjustedSeries,
  type CopyResult,
} from "@strategy-lab/engine";
import type { PoliticianTradeType, TradeOwner } from "@strategy-lab/shared";
import { getDb } from "./db";
import { loadAdjusted } from "./prices";

export const TYPE_LABEL: Record<PoliticianTradeType, string> = {
  buy: "Bought",
  sell: "Sold all",
  "partial-sell": "Sold some",
  exchange: "Exchanged",
  other: "Other",
};

export const OWNER_LABEL: Record<TradeOwner, string> = {
  self: "Their own",
  spouse: "Spouse",
  joint: "Joint",
  child: "Child",
  unknown: "Not stated",
};

export const CHAMBER_LABEL = { house: "House", senate: "Senate" } as const;

/** "CA11" -> "California, 11th district" is overkill; "CA-11" reads fine. */
export const placeLabel = (chamber: "house" | "senate", state?: string) =>
  chamber === "house" && state ? `${state.slice(0, 2)}-${state.slice(2)}` : (state ?? "");

export interface CopyTest {
  since: string;
  perBuy: number;
  capital: number;
  buys: number;
  disclosed: CopyResult;
  traded: CopyResult;
  /** Tickers they bought that have no stored prices yet. */
  missing: string[];
}

/**
 * "If I'd copied every purchase they reported since `since`": runs the copy
 * simulation twice, once honestly (from the report day) and once from their own
 * trade day, which nobody outside could have done. The pot gets exactly enough
 * money for every purchase, so none is skipped for lack of cash.
 */
export async function copyTest(
  memberKeys: string[],
  opts: { since: string; perBuy: number; includeFamily: boolean },
): Promise<CopyTest | null> {
  const db = getDb();
  const trades = (
    await listPoliticianTrades(db, {
      memberKeys,
      copyableOnly: true,
      types: ["buy", "sell", "partial-sell"],
    })
  ).filter((t) => opts.includeFamily || t.owner === "self" || t.owner === "joint");
  const symbols = [...new Set(trades.map((t) => t.symbol!))];
  const series = await loadAdjusted([...symbols, "SPY"]);
  const spy = series.get("SPY");
  if (!spy) return null;
  const inWindow = trades.filter((t) => t.type === "buy" && t.disclosedDate >= opts.since);
  const buys = inWindow.filter((t) => series.has(t.symbol!)).length;
  const missing = [
    ...new Set(inWindow.filter((t) => !series.has(t.symbol!)).map((t) => t.symbol!)),
  ];
  const capital = Math.max(opts.perBuy, buys * opts.perBuy);
  const common = {
    trades: trades.map((t) => ({ ...t, symbol: t.symbol! })),
    series,
    benchmark: spy,
    start: opts.since,
    capital,
    perBuy: opts.perBuy,
  };
  return {
    since: opts.since,
    perBuy: opts.perBuy,
    capital,
    buys,
    disclosed: simulateCopyTrades(common),
    traded: simulateCopyTrades({ ...common, when: "traded" }),
    missing,
  };
}

export interface TradeRow {
  id: string;
  trade: PoliticianTradeDoc;
  /** $1,000 copied: value now, from the report day and from their trade day. */
  whatIf: ReturnType<typeof singleTradeWhatIf> | null;
}

/** Adds a "$1,000 copied" what-if to each purchase that has prices. */
export async function withWhatIfs(
  trades: PoliticianTradeDoc[],
  amount = 1000,
): Promise<TradeRow[]> {
  const symbols = [
    ...new Set(trades.filter((t) => t.copyable && t.type === "buy").map((t) => t.symbol!)),
  ];
  const series: Map<string, AdjustedSeries> = symbols.length
    ? await loadAdjusted(symbols)
    : new Map();
  return trades.map((t) => ({
    id: t._id.toHexString(),
    trade: t,
    whatIf:
      t.copyable && t.type === "buy" && series.has(t.symbol!)
        ? singleTradeWhatIf(
            series.get(t.symbol!),
            { symbol: t.symbol!, tradeDate: t.tradeDate, disclosedDate: t.disclosedDate },
            amount,
          )
        : null,
  }));
}
