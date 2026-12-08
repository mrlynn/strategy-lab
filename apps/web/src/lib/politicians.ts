import "server-only";
import { listPoliticianTrades, type PoliticianTradeDoc } from "@strategy-lab/db";
import {
  simulateCopyTrades,
  singleTradeWhatIf,
  tradePrices,
  type TradePrices,
  type AdjustedSeries,
  type CopyResult,
} from "@strategy-lab/engine";
import { getDb } from "./db";
import type { TradeView } from "./politician-filters";
import { loadAdjusted } from "./prices";

export { CHAMBER_LABEL, OWNER_LABEL, TYPE_LABEL, placeLabel } from "./politician-filters";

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
  /** Estimated prices around the trade, for stocks and funds with stored prices. */
  prices: TradePrices | null;
}

/** Adds estimated prices to each stock or fund trade, and a "$1,000 copied" what-if to each purchase. */
export async function withWhatIfs(
  trades: PoliticianTradeDoc[],
  amount = 1000,
): Promise<TradeRow[]> {
  const symbols = [...new Set(trades.filter((t) => t.copyable && t.symbol).map((t) => t.symbol!))];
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
    prices: t.copyable && series.has(t.symbol!) ? tradePrices(series.get(t.symbol!), t) : null,
  }));
}

/** Trade lines with their what-ifs, ready to hand to a client component. */
export async function tradeViews(trades: PoliticianTradeDoc[]): Promise<TradeView[]> {
  return (await withWhatIfs(trades)).map(({ id, trade: t, whatIf, prices }) => ({
    id,
    memberKey: t.memberKey,
    memberName: t.memberName,
    chamber: t.chamber,
    ...(t.state ? { state: t.state } : {}),
    ...(t.party ? { party: t.party } : {}),
    ...(t.photoId ? { photoId: t.photoId } : {}),
    ...(t.symbol ? { symbol: t.symbol } : {}),
    copyable: t.copyable,
    assetName: t.assetName,
    ...(t.assetType ? { assetType: t.assetType } : {}),
    type: t.type,
    owner: t.owner,
    tradeDate: t.tradeDate,
    disclosedDate: t.disclosedDate,
    lateDays: t.lateDays,
    amountText: t.amountText,
    amountMin: t.amountMin,
    amountMax: t.amountMax ?? null,
    url: t.url,
    copied: whatIf?.fromDisclosure
      ? { value: whatIf.fromDisclosure.value, change: whatIf.fromDisclosure.change }
      : null,
    theirs: whatIf?.fromTrade
      ? { value: whatIf.fromTrade.value, change: whatIf.fromTrade.change }
      : null,
    copyPending: !!whatIf && !whatIf.fromDisclosure,
    prices,
  }));
}
