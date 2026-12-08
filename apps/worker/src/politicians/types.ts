import type { PoliticianTrade } from "@strategy-lab/shared";

/** One trade line as read from a report, before it is tied to a person and filing. */
export type ParsedTrade = Pick<
  PoliticianTrade,
  | "assetName"
  | "symbol"
  | "assetCode"
  | "assetType"
  | "copyable"
  | "type"
  | "owner"
  | "tradeDate"
  | "amountMin"
  | "amountMax"
  | "amountText"
  | "comment"
>;
