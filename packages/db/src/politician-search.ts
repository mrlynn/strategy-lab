import type { Db, Filter, Sort } from "mongodb";
import type { Chamber, Party, PoliticianTradeType } from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";
import type { PhotoInfo } from "./politician-photos";
import {
  escapeRegex,
  politicianFilingsCollection,
  politicianTradesCollection,
  type PoliticianTradeDoc,
} from "./politicians";

// ---------- Party and official names ----------

/** One person's party and official name, from the public current-members list. */
export interface PoliticianProfileDoc {
  _id: string; // memberKey
  bioguide: string;
  officialName: string;
  party: Party;
  chamber: Chamber;
  state: string;
  district?: number;
  /** Set once the worker has stored this person's official portrait. */
  photo?: PhotoInfo;
  updatedAt: Date;
}

/**
 * What a profile adds to each trade line: party, official name, the photo id
 * once a portrait is stored, and for senators the state (their reports don't
 * say; House reports give the seat).
 */
export function profileFields(
  p: Pick<PoliticianProfileDoc, "party" | "officialName" | "chamber" | "state" | "bioguide"> & {
    photo?: PhotoInfo | undefined;
  },
): { party: Party; memberName: string; state?: string; photoId?: string } {
  return {
    party: p.party,
    memberName: p.officialName,
    ...(p.chamber === "senate" && p.state ? { state: p.state } : {}),
    ...(p.photo ? { photoId: p.bioguide } : {}),
  };
}

export function politicianProfilesCollection(db: Db) {
  return db.collection<PoliticianProfileDoc>(COLLECTIONS.politicianProfiles);
}

/** Everyone in the trade lines, for matching against the members list. */
export async function distinctPoliticians(
  db: Db,
): Promise<{ memberKey: string; memberName: string; chamber: Chamber; state?: string }[]> {
  const rows = await politicianTradesCollection(db)
    .aggregate<{ _id: string; memberName: string; chamber: Chamber; state?: string }>([
      {
        $group: {
          _id: "$memberKey",
          memberName: { $first: "$memberName" },
          chamber: { $first: "$chamber" },
          state: { $first: "$state" },
        },
      },
    ])
    .toArray();
  return rows.map((r) => ({
    memberKey: r._id,
    memberName: r.memberName,
    chamber: r.chamber,
    ...(r.state ? { state: r.state } : {}),
  }));
}

/**
 * Saves profiles and copies party and official name onto the person's trade
 * lines and reports, so searches and filters need no join.
 */
export async function saveProfiles(
  db: Db,
  profiles: (Omit<PoliticianProfileDoc, "_id" | "updatedAt"> & { memberKey: string })[],
  now = new Date(),
): Promise<number> {
  let changed = 0;
  for (const p of profiles) {
    const { memberKey, ...rest } = p;
    await politicianProfilesCollection(db).replaceOne(
      { _id: memberKey },
      { ...rest, updatedAt: now },
      { upsert: true },
    );
    const set = profileFields(p);
    const r = await politicianTradesCollection(db).updateMany(
      { memberKey, $or: Object.entries(set).map(([k, v]) => ({ [k]: { $ne: v } })) },
      { $set: set },
    );
    await politicianFilingsCollection(db).updateMany(
      { memberKey },
      { $set: { memberName: p.officialName, ...(set.state ? { state: set.state } : {}) } },
    );
    changed += r.modifiedCount;
  }
  return changed;
}

export async function profileFor(db: Db, memberKey: string): Promise<PoliticianProfileDoc | null> {
  return politicianProfilesCollection(db).findOne({ _id: memberKey });
}

// ---------- Searching trade lines ----------

export type TradeSide = "buy" | "sell";
export type TradeSort = "disclosed" | "traded" | "amount" | "delay" | "name" | "symbol";

export interface TradeSearch {
  /** Words to find in the person's name, the ticker or the company name. */
  q?: string;
  side?: TradeSide;
  chamber?: Chamber;
  party?: Party;
  memberKeys?: string[];
  symbol?: string;
  /** Only stocks and funds with a ticker. */
  stocksOnly?: boolean;
  disclosedFrom?: string;
  /** Lower end of the reported range is at least this. */
  minAmount?: number;
  sort?: TradeSort;
  dir?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

const SELLS: PoliticianTradeType[] = ["sell", "partial-sell"];

/** Builds the MongoDB filter for a trade search. Exported for tests. */
export function tradeSearchFilter(s: TradeSearch): Filter<PoliticianTradeDoc> {
  const f: Filter<PoliticianTradeDoc> = {};
  if (s.side === "buy") f.type = "buy";
  if (s.side === "sell") f.type = { $in: SELLS };
  if (s.chamber) f.chamber = s.chamber;
  if (s.party) f.party = s.party;
  if (s.memberKeys) f.memberKey = { $in: s.memberKeys };
  if (s.symbol) f.symbol = s.symbol.toUpperCase();
  if (s.stocksOnly) f.copyable = true;
  if (s.disclosedFrom) f.disclosedDate = { $gte: s.disclosedFrom };
  if (s.minAmount) f.amountMin = { $gte: s.minAmount };
  const q = s.q?.trim();
  if (q) {
    // Every word must match somewhere: "pelosi nvda" finds Pelosi's NVIDIA trades.
    f.$and = q
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => {
        const re = new RegExp(escapeRegex(w), "i");
        const ticker = w.toUpperCase().replace(/^\$/, "");
        // "TX" or "CA-11" also finds the people who hold that seat.
        const seat = w.replace(/-/g, "").toUpperCase();
        return {
          $or: [
            { memberName: re },
            { assetName: re },
            ...(/^[A-Z][A-Z.]{0,5}$/.test(ticker) ? [{ symbol: ticker }] : []),
            ...(/^[A-Z]{2}\d{0,2}$/.test(seat) ? [{ state: new RegExp(`^${seat}`) }] : []),
          ],
        };
      });
  }
  return f;
}

const SORTS: Record<TradeSort, string[]> = {
  disclosed: ["disclosedDate", "tradeDate"],
  traded: ["tradeDate", "disclosedDate"],
  amount: ["amountMin", "disclosedDate"],
  delay: ["lateDays", "disclosedDate"],
  name: ["memberName", "disclosedDate"],
  symbol: ["symbol", "disclosedDate"],
};

export async function searchPoliticianTrades(
  db: Db,
  s: TradeSearch,
): Promise<{ rows: PoliticianTradeDoc[]; total: number; page: number; pageSize: number }> {
  const filter = tradeSearchFilter(s);
  const pageSize = Math.min(Math.max(s.pageSize ?? 50, 1), 200);
  const dir = s.dir === "asc" ? 1 : -1;
  const [first, second] = SORTS[s.sort ?? "disclosed"];
  // Names and tickers read naturally A to Z; numbers and dates biggest or newest first.
  const sort: Sort = { [first!]: dir, [second!]: -1, _id: 1 };
  const col = politicianTradesCollection(db);
  const total = await col.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(s.page ?? 1, 1), pages);
  const rows = await col
    .find(filter)
    .sort(sort)
    .skip((page - 1) * pageSize)
    .limit(pageSize)
    .toArray();
  return { rows, total, page, pageSize };
}

// ---------- Suggestions while typing ----------

export interface PoliticianSuggestions {
  people: {
    memberKey: string;
    memberName: string;
    chamber: Chamber;
    party?: Party;
    state?: string;
    /** Bioguide ID when a photo is stored: /api/politicians/photo/{photoId}. */
    photoId?: string;
    trades: number;
  }[];
  stocks: { symbol: string; assetName: string; trades: number; people: number }[];
}

/** People and stocks that match what's typed, most traded first. */
export async function politicianSuggestions(
  db: Db,
  q: string,
  limit = 6,
): Promise<PoliticianSuggestions> {
  const text = q.trim();
  if (!text) return { people: [], stocks: [] };
  const re = new RegExp(escapeRegex(text), "i");
  const starts = new RegExp(`^${escapeRegex(text)}`, "i");
  const col = politicianTradesCollection(db);
  const [people, stocks] = await Promise.all([
    col
      .aggregate<PoliticianSuggestions["people"][number] & { _id: string }>([
        { $match: { memberName: re } },
        {
          $group: {
            _id: "$memberKey",
            memberName: { $first: "$memberName" },
            chamber: { $first: "$chamber" },
            party: { $first: "$party" },
            state: { $first: "$state" },
            photoId: { $max: "$photoId" },
            trades: { $sum: 1 },
          },
        },
        { $sort: { trades: -1 } },
        { $limit: limit },
      ])
      .toArray(),
    col
      .aggregate<{ _id: string; assetName: string; trades: number; people: string[] }>([
        { $match: { copyable: true, $or: [{ symbol: starts }, { assetName: re }] } },
        {
          $group: {
            _id: "$symbol",
            assetName: { $first: "$assetName" },
            trades: { $sum: 1 },
            people: { $addToSet: "$memberKey" },
          },
        },
        { $sort: { trades: -1 } },
        { $limit: limit },
      ])
      .toArray(),
  ]);
  return {
    people: people.map(({ _id, photoId, ...p }) => ({
      ...p,
      ...(photoId ? { photoId } : {}),
      memberKey: _id,
    })),
    stocks: stocks.map((s) => ({
      symbol: s._id,
      assetName: s.assetName,
      trades: s.trades,
      people: s.people.length,
    })),
  };
}
