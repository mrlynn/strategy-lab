/**
 * Stock trades by members of Congress, from their public STOCK Act reports
 * ("periodic transaction reports"). Both chambers publish them for free:
 * the House Clerk and the Senate's eFD site. Two things to keep in mind:
 *
 * - Reports arrive late. Members have up to 45 days after a trade to report it,
 *   so anything you copy uses the day the report was made public, never the
 *   day of the trade, which nobody outside knew about yet.
 * - Amounts are ranges ("$1,001 - $15,000"), never exact dollar figures.
 */

export type Chamber = "house" | "senate";

/** Democrat, Republican or independent (independents who caucus with a party count as I). */
export type Party = "D" | "R" | "I";

export type PoliticianTradeType = "buy" | "sell" | "partial-sell" | "exchange" | "other";

/** Who owned the account the trade was made in. */
export type TradeOwner = "self" | "spouse" | "joint" | "child" | "unknown";

/** One trade line from one report. */
export interface PoliticianTrade {
  _id: string;
  chamber: Chamber;
  /** Stable key for the person, e.g. "house-ca-pelosi-nancy". */
  memberKey: string;
  memberName: string;
  /** Two-letter state, plus district for the House, e.g. "CA11". */
  state?: string;
  /** Filled in from the members list; missing for people we couldn't match. */
  party?: Party;
  /** Bioguide ID, set once the person's official photo is stored locally. */
  photoId?: string;
  /** The report this line came from. */
  filingId: string;
  /** Ticker as written in the report, upper case. Missing for bonds, funds without one, etc. */
  symbol?: string;
  assetName: string;
  /** Short code from the report, e.g. "ST" (stock), "EF" (fund), "OP" (option). */
  assetCode?: string;
  /** Plain name of the asset type, e.g. "Stock". */
  assetType?: string;
  /** A stock or fund with a ticker: something a copy-trade can buy. */
  copyable: boolean;
  type: PoliticianTradeType;
  owner: TradeOwner;
  /** When the trade happened (YYYY-MM-DD). */
  tradeDate: string;
  /** When the report was made public (YYYY-MM-DD). Copy-trades use this day. */
  disclosedDate: string;
  /** Days between the trade and the report. */
  lateDays: number;
  amountMin: number;
  /** Null for the open-ended top band ("Over $50,000,000"). */
  amountMax: number | null;
  /** The range as written, e.g. "$1,001 - $15,000". */
  amountText: string;
  comment?: string;
  /** Link to the original report. */
  url: string;
}

export type FilingFormat = "electronic" | "paper";

/** One report we know about. Paper reports are scanned images we can't read. */
export interface PoliticianFiling {
  _id: string;
  chamber: Chamber;
  memberKey: string;
  memberName: string;
  state?: string;
  disclosedDate: string;
  format: FilingFormat;
  url: string;
  status: "parsed" | "unreadable" | "failed";
  tradeCount: number;
  error?: string;
  fetchedAt: Date;
}

/** A person, summarised from their trades. */
export interface PoliticianSummary {
  memberKey: string;
  memberName: string;
  chamber: Chamber;
  state?: string;
  party?: Party;
  /** Bioguide ID when a photo is stored: /api/politicians/photo/{photoId}. */
  photoId?: string;
  trades: number;
  buys: number;
  sells: number;
  lastDisclosed: string;
  /** Middle of the road delay between trade and report, in days. */
  medianLateDays: number | null;
  topSymbols: string[];
  followed?: boolean;
}

export interface FollowedPolitician {
  memberKey: string;
  memberName: string;
  chamber: Chamber;
  followedAt: Date;
}

/** Status of the disclosure download, shown on the page. */
export interface PoliticianDataStatus {
  lastRunAt?: Date;
  lastError?: string;
  /** Earliest year downloaded. */
  fromYear?: number;
  filings: number;
  trades: number;
  paperFilings: number;
}

/** Download new congressional trade reports, then prices for the tickers in them. */
export interface RefreshPoliticiansPayload {
  /** Download reports from this year on. Defaults to two years back. */
  fromYear?: number;
  /** Re-read reports we already have. */
  reparse?: boolean;
  /** Also fetch prices for these people's tickers. Defaults to followed people and copy pots. */
  memberKeys?: string[];
}

/** Settings for a pot sleeve that copies people's disclosed trades. */
export interface CopyTradeSettings {
  members: { memberKey: string; memberName: string }[];
  /** Dollars put into each disclosed purchase. */
  perBuy: number;
  /** Include trades in a spouse's or child's account (default true). */
  includeFamily?: boolean;
}
