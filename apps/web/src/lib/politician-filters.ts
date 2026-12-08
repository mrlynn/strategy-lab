/**
 * The politicians pages keep every filter in the URL, so a search can be
 * bookmarked, shared, and undone with the back button. Used on both server and
 * client.
 */
import type { TradePrices } from "@strategy-lab/engine";
import type { Chamber, Party, PoliticianTradeType, TradeOwner } from "@strategy-lab/shared";

export type View = "trades" | "people";
export type Side = "all" | "buy" | "sell";
export type Period = "30d" | "90d" | "1y" | "all";
export type TradeSortKey = "disclosed" | "traded" | "amount" | "delay" | "name" | "symbol";
export type PeopleSortKey = "trades" | "buys" | "sells" | "recent" | "delay" | "name";

export interface PoliticianFilters {
  view: View;
  q: string;
  side: Side;
  chamber: Chamber | "";
  party: Party | "";
  period: Period;
  /** Lower end of the amount range, in dollars; 0 = any. */
  min: number;
  /** Include bonds, options, private funds and the like. */
  everything: boolean;
  following: boolean;
  sort: string;
  dir: "asc" | "desc";
  page: number;
}

export const DEFAULTS: PoliticianFilters = {
  view: "trades",
  q: "",
  side: "all",
  chamber: "",
  party: "",
  period: "90d",
  min: 0,
  everything: false,
  following: false,
  sort: "",
  dir: "desc",
  page: 1,
};

export const PERIODS: { value: Period; label: string; days: number | null }[] = [
  { value: "30d", label: "Past 30 days", days: 30 },
  { value: "90d", label: "Past 90 days", days: 90 },
  { value: "1y", label: "Past year", days: 365 },
  { value: "all", label: "All time", days: null },
];

export const AMOUNTS: { value: number; label: string }[] = [
  { value: 0, label: "Any amount" },
  { value: 15_001, label: "$15,000+" },
  { value: 50_001, label: "$50,000+" },
  { value: 250_001, label: "$250,000+" },
  { value: 1_000_001, label: "$1 million+" },
];

export const TRADE_SORTS: TradeSortKey[] = [
  "disclosed",
  "traded",
  "amount",
  "delay",
  "name",
  "symbol",
];
export const PEOPLE_SORTS: PeopleSortKey[] = ["trades", "buys", "sells", "recent", "delay", "name"];

type Raw = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export function parseFilters(sp: Raw): PoliticianFilters {
  const view = one(sp.view) === "people" ? "people" : "trades";
  const side = one(sp.side);
  const chamber = one(sp.chamber);
  const party = one(sp.party).toUpperCase();
  const period = one(sp.period);
  const min = Number(one(sp.min));
  const sort = one(sp.sort);
  const page = Number(one(sp.page));
  return {
    view,
    q: one(sp.q).slice(0, 100),
    side: side === "buy" || side === "sell" ? side : "all",
    chamber: chamber === "house" || chamber === "senate" ? chamber : "",
    party: party === "D" || party === "R" || party === "I" ? party : "",
    period: PERIODS.some((p) => p.value === period) ? (period as Period) : DEFAULTS.period,
    min: AMOUNTS.some((a) => a.value === min) ? min : 0,
    everything: one(sp.everything) === "1",
    following: one(sp.following) === "1",
    sort: (view === "people" ? (PEOPLE_SORTS as string[]) : (TRADE_SORTS as string[])).includes(
      sort,
    )
      ? sort
      : "",
    dir: one(sp.dir) === "asc" ? "asc" : "desc",
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The URL for these filters with `patch` applied. Changing any filter goes back to page 1. */
export function filtersHref(
  base: string,
  f: PoliticianFilters,
  patch: Partial<PoliticianFilters> = {},
): string {
  const next = { ...f, ...patch };
  if (!("page" in patch)) next.page = 1;
  if ("view" in patch && patch.view !== f.view) {
    next.sort = "";
    next.dir = "desc";
  }
  const q = new URLSearchParams();
  for (const k of Object.keys(DEFAULTS) as (keyof PoliticianFilters)[]) {
    const v = next[k];
    if (v === DEFAULTS[k]) continue;
    q.set(k, typeof v === "boolean" ? "1" : String(v));
  }
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

/** True when anything other than the view and paging differs from the defaults. */
export function hasFilters(f: PoliticianFilters): boolean {
  return (
    !!f.q ||
    f.side !== "all" ||
    !!f.chamber ||
    !!f.party ||
    f.period !== DEFAULTS.period ||
    f.min > 0 ||
    f.everything ||
    f.following
  );
}

export function periodStart(period: Period, today: string): string | undefined {
  const days = PERIODS.find((p) => p.value === period)?.days;
  if (!days) return undefined;
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export const PARTY_LABEL: Record<Party, string> = {
  D: "Democrat",
  R: "Republican",
  I: "Independent",
};

/** One trade line as the browser gets it: plain values only. */
export interface TradeView {
  id: string;
  memberKey: string;
  memberName: string;
  chamber: Chamber;
  state?: string;
  party?: Party;
  /** Bioguide ID when the person's photo is stored. */
  photoId?: string;
  symbol?: string;
  copyable: boolean;
  assetName: string;
  assetType?: string;
  type: PoliticianTradeType;
  owner: TradeOwner;
  tradeDate: string;
  disclosedDate: string;
  lateDays: number;
  amountText: string;
  amountMin: number;
  amountMax: number | null;
  url: string;
  /** "$1,000 copied" from the report day, and from their own trade day. */
  copied: { value: number; change: number } | null;
  theirs: { value: number; change: number } | null;
  /** A purchase with prices, but too recent to have filled yet. */
  copyPending: boolean;
  /** Estimated prices (reports don't give one); null without stored prices. */
  prices: TradePrices | null;
}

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

const short = (n: number) =>
  n >= 1_000_000
    ? `$${+(n / 1_000_000).toFixed(1)}M`
    : n >= 1_000
      ? `$${Math.round(n / 1_000)}K`
      : `$${Math.round(n)}`;

/** "$1,000,001 - $5,000,000" -> "$1M–$5M"; the full text goes in a tooltip. */
export function shortAmount(min: number, max: number | null): string {
  if (max == null) return `Over ${short(min)}`;
  if (max === min) return short(min);
  return `${short(min > 1000 && min % 1000 === 1 ? min - 1 : min)}–${short(max)}`;
}
