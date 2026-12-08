import { ObjectId, type Db, type Filter } from "mongodb";
import type {
  Chamber,
  FollowedPolitician,
  PoliticianDataStatus,
  PoliticianFiling,
  PoliticianSummary,
  PoliticianTrade,
  Party,
} from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/** Report ids are the Clerk's DocID or the Senate's report id, prefixed by chamber. */
export type PoliticianFilingDoc = Omit<PoliticianFiling, "_id"> & { _id: string };
export type PoliticianTradeDoc = Omit<PoliticianTrade, "_id"> & { _id: ObjectId };
export type FollowedPoliticianDoc = FollowedPolitician & { _id?: ObjectId };

interface PoliticianStatusDoc {
  _id: "politicians";
  lastRunAt?: Date;
  lastError?: string;
  fromYear?: number;
}

export function politicianFilingsCollection(db: Db) {
  return db.collection<PoliticianFilingDoc>(COLLECTIONS.politicianFilings);
}
export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function politicianTradesCollection(db: Db) {
  return db.collection<PoliticianTradeDoc>(COLLECTIONS.politicianTrades);
}
export function followedPoliticiansCollection(db: Db) {
  return db.collection<FollowedPoliticianDoc>(COLLECTIONS.followedPoliticians);
}
const statusCollection = (db: Db) => db.collection<PoliticianStatusDoc>(COLLECTIONS.appState);

export async function knownFilingIds(db: Db, chamber: Chamber): Promise<Set<string>> {
  const docs = await politicianFilingsCollection(db)
    // Failed reads are tried again next time.
    .find({ chamber, status: { $ne: "failed" } }, { projection: { _id: 1 } })
    .toArray();
  return new Set(docs.map((d) => d._id));
}

type TradeInput = Omit<PoliticianTrade, "_id" | "filingId">;

const signature = (
  t: Pick<
    PoliticianTrade,
    "memberKey" | "tradeDate" | "assetName" | "type" | "owner" | "amountText"
  >,
) => [t.memberKey, t.tradeDate, t.assetName.toLowerCase(), t.type, t.owner, t.amountText].join("|");

/**
 * Saves one report and replaces its trade lines. An amended report usually
 * repeats the original's lines, so for amendments, lines that match one the
 * person already reported are skipped rather than counted twice.
 */
export async function saveFiling(
  db: Db,
  filing: PoliticianFilingDoc,
  trades: TradeInput[],
  opts: { amendment?: boolean } = {},
): Promise<number> {
  const col = politicianTradesCollection(db);
  await col.deleteMany({ filingId: filing._id });
  let keep = trades;
  if (opts.amendment && trades.length) {
    const existing = await col
      .find(
        { memberKey: filing.memberKey },
        {
          projection: {
            _id: 0,
            memberKey: 1,
            tradeDate: 1,
            assetName: 1,
            type: 1,
            owner: 1,
            amountText: 1,
          },
        },
      )
      .toArray();
    const counts = new Map<string, number>();
    for (const e of existing) counts.set(signature(e), (counts.get(signature(e)) ?? 0) + 1);
    keep = trades.filter((t) => {
      const k = signature(t);
      const n = counts.get(k) ?? 0;
      if (n > 0) {
        counts.set(k, n - 1);
        return false;
      }
      return true;
    });
  }
  // Party and official name come from the members list once the person is matched.
  const profile = await db
    .collection<{
      _id: string;
      party: Party;
      officialName: string;
      chamber: Chamber;
      state: string;
      bioguide: string;
      photo?: unknown;
    }>(COLLECTIONS.politicianProfiles)
    .findOne({ _id: filing.memberKey });
  // Senate reports don't give the state; House reports give the seat, so keep that.
  const senatorState = profile?.chamber === "senate" && profile.state ? profile.state : undefined;
  const fromProfile = profile
    ? {
        party: profile.party,
        memberName: profile.officialName,
        ...(senatorState ? { state: senatorState } : {}),
        ...(profile.photo ? { photoId: profile.bioguide } : {}),
      }
    : {};
  if (profile)
    filing = {
      ...filing,
      memberName: profile.officialName,
      ...(senatorState ? { state: senatorState } : {}),
    };
  if (keep.length)
    await col.insertMany(
      keep.map((t) => ({
        ...t,
        ...fromProfile,
        _id: new ObjectId(),
        filingId: filing._id,
      })),
    );
  await politicianFilingsCollection(db).replaceOne(
    { _id: filing._id },
    { ...filing, tradeCount: keep.length },
    { upsert: true },
  );
  return keep.length;
}

export interface TradeQuery {
  memberKeys?: string[];
  symbol?: string;
  chamber?: Chamber;
  types?: PoliticianTrade["type"][];
  /** Only stocks and funds with a ticker. */
  copyableOnly?: boolean;
  disclosedFrom?: string;
  limit?: number;
}

export async function listPoliticianTrades(
  db: Db,
  q: TradeQuery = {},
): Promise<PoliticianTradeDoc[]> {
  const f: Filter<PoliticianTradeDoc> = {};
  if (q.memberKeys) f.memberKey = { $in: q.memberKeys };
  if (q.symbol) f.symbol = q.symbol.toUpperCase();
  if (q.chamber) f.chamber = q.chamber;
  if (q.types) f.type = { $in: q.types };
  if (q.copyableOnly) f.copyable = true;
  if (q.disclosedFrom) f.disclosedDate = { $gte: q.disclosedFrom };
  const cur = politicianTradesCollection(db)
    .find(f)
    .sort({ disclosedDate: -1, tradeDate: -1, _id: 1 });
  if (q.limit) cur.limit(q.limit);
  return cur.toArray();
}

/** Everyone with at least one trade line, busiest first. */
export type PeopleSort = "trades" | "buys" | "sells" | "recent" | "delay" | "name";

export interface PeopleQuery {
  sinceDisclosed?: string;
  /** Matches name, state ("CA", "CA-11") or a ticker they traded. */
  q?: string;
  chamber?: Chamber;
  party?: Party;
  memberKeys?: string[];
  sort?: PeopleSort;
}

/** Everyone with at least one trade line, busiest first unless sorted otherwise. */
export async function listPoliticians(
  db: Db,
  opts: PeopleQuery = {},
): Promise<PoliticianSummary[]> {
  const followed = new Set((await listFollowedPoliticians(db)).map((f) => f.memberKey));
  const match: Filter<PoliticianTradeDoc> = {};
  if (opts.sinceDisclosed) match.disclosedDate = { $gte: opts.sinceDisclosed };
  if (opts.chamber) match.chamber = opts.chamber;
  if (opts.party) match.party = opts.party;
  if (opts.memberKeys) match.memberKey = { $in: opts.memberKeys };
  const q = opts.q?.trim();
  if (q) {
    // People whose name or seat matches, or who traded a matching ticker.
    const re = new RegExp(escapeRegex(q), "i");
    const seat = q.replace(/[-\s]/g, "").toUpperCase();
    const keys = await politicianTradesCollection(db).distinct("memberKey", {
      $or: [
        { memberName: re },
        { symbol: q.toUpperCase().replace(/^\$/, "") },
        ...(/^[A-Z]{2}\d{0,2}$/.test(seat) ? [{ state: new RegExp(`^${seat}`) }] : []),
      ],
    });
    match.memberKey = opts.memberKeys
      ? { $in: keys.filter((k) => opts.memberKeys!.includes(k)) }
      : { $in: keys };
  }
  const rows = await politicianTradesCollection(db)
    .aggregate<{
      _id: string;
      memberName: string;
      chamber: Chamber;
      state?: string;
      party?: Party;
      photoId?: string;
      trades: number;
      buys: number;
      sells: number;
      lastDisclosed: string;
      late: number[];
      symbols: (string | null)[];
    }>([
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      { $sort: { disclosedDate: -1 } },
      {
        $group: {
          _id: "$memberKey",
          memberName: { $first: "$memberName" },
          chamber: { $first: "$chamber" },
          state: { $first: "$state" },
          party: { $first: "$party" },
          photoId: { $max: "$photoId" },
          trades: { $sum: 1 },
          buys: { $sum: { $cond: [{ $eq: ["$type", "buy"] }, 1, 0] } },
          sells: { $sum: { $cond: [{ $in: ["$type", ["sell", "partial-sell"]] }, 1, 0] } },
          lastDisclosed: { $max: "$disclosedDate" },
          late: { $push: "$lateDays" },
          symbols: { $push: { $cond: ["$copyable", "$symbol", null] } },
        },
      },
    ])
    .toArray();
  const people: PoliticianSummary[] = rows.map((r) => {
    const late = [...r.late].sort((a, b) => a - b);
    const counts = new Map<string, number>();
    for (const s of r.symbols) if (s) counts.set(s, (counts.get(s) ?? 0) + 1);
    return {
      memberKey: r._id,
      memberName: r.memberName,
      chamber: r.chamber,
      ...(r.state ? { state: r.state } : {}),
      ...(r.party ? { party: r.party } : {}),
      ...(r.photoId ? { photoId: r.photoId } : {}),
      trades: r.trades,
      buys: r.buys,
      sells: r.sells,
      lastDisclosed: r.lastDisclosed,
      medianLateDays: late.length ? late[Math.floor(late.length / 2)]! : null,
      topSymbols: [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([s]) => s),
      followed: followed.has(r._id),
    };
  });
  const by: Record<PeopleSort, (a: PoliticianSummary, b: PoliticianSummary) => number> = {
    trades: (a, b) => b.trades - a.trades,
    buys: (a, b) => b.buys - a.buys,
    sells: (a, b) => b.sells - a.sells,
    recent: (a, b) =>
      a.lastDisclosed < b.lastDisclosed ? 1 : a.lastDisclosed > b.lastDisclosed ? -1 : 0,
    delay: (a, b) => (b.medianLateDays ?? -1) - (a.medianLateDays ?? -1),
    name: (a, b) => lastName(a.memberName).localeCompare(lastName(b.memberName)),
  };
  return people.sort((a, b) => by[opts.sort ?? "trades"](a, b) || b.trades - a.trades);
}

const lastName = (n: string) =>
  n
    .replace(/,?\s+(Jr\.?|Sr\.?|II|III|IV)$/i, "")
    .split(" ")
    .at(-1) ?? n;

export async function getPolitician(db: Db, memberKey: string): Promise<PoliticianSummary | null> {
  const [s] = await listPoliticians(db, { memberKeys: [memberKey] });
  return s ?? null;
}

export async function listPoliticianFilings(
  db: Db,
  q: { memberKey?: string; status?: PoliticianFiling["status"]; limit?: number } = {},
): Promise<PoliticianFilingDoc[]> {
  const f: Filter<PoliticianFilingDoc> = {};
  if (q.memberKey) f.memberKey = q.memberKey;
  if (q.status) f.status = q.status;
  return politicianFilingsCollection(db)
    .find(f)
    .sort({ disclosedDate: -1 })
    .limit(q.limit ?? 200)
    .toArray();
}

export async function listFollowedPoliticians(db: Db): Promise<FollowedPoliticianDoc[]> {
  return followedPoliticiansCollection(db).find({}).sort({ followedAt: 1 }).toArray();
}

export async function followPolitician(
  db: Db,
  p: Omit<FollowedPolitician, "followedAt">,
  now = new Date(),
): Promise<void> {
  await followedPoliticiansCollection(db).updateOne(
    { memberKey: p.memberKey },
    { $setOnInsert: { ...p, followedAt: now } },
    { upsert: true },
  );
}

export async function unfollowPolitician(db: Db, memberKey: string): Promise<void> {
  await followedPoliticiansCollection(db).deleteOne({ memberKey });
}

/** Tickers (stocks and funds) these people traded. */
export async function politicianSymbols(db: Db, memberKeys: readonly string[]): Promise<string[]> {
  if (!memberKeys.length) return [];
  const s = await politicianTradesCollection(db).distinct("symbol", {
    memberKey: { $in: [...memberKeys] },
    copyable: true,
  });
  return (s.filter(Boolean) as string[]).sort();
}

/** Tickers bought or sold in reports disclosed on or after a date (for prices and what-ifs). */
export async function recentlyTradedSymbols(db: Db, since: string): Promise<string[]> {
  const s = await politicianTradesCollection(db).distinct("symbol", {
    disclosedDate: { $gte: since },
    copyable: true,
    type: { $in: ["buy", "sell", "partial-sell"] },
  });
  return (s.filter(Boolean) as string[]).sort();
}

export async function setPoliticianStatus(
  db: Db,
  patch: { lastRunAt?: Date; lastError?: string | null; fromYear?: number },
): Promise<void> {
  const { lastError, ...rest } = patch;
  await statusCollection(db).updateOne(
    { _id: "politicians" },
    {
      $set: { ...rest, ...(lastError ? { lastError } : {}) },
      ...(lastError === null ? { $unset: { lastError: "" } } : {}),
    },
    { upsert: true },
  );
}

export async function politicianDataStatus(db: Db): Promise<PoliticianDataStatus> {
  const [status, filings, trades, paperFilings] = await Promise.all([
    statusCollection(db).findOne({ _id: "politicians" }),
    politicianFilingsCollection(db).countDocuments({}),
    politicianTradesCollection(db).countDocuments({}),
    politicianFilingsCollection(db).countDocuments({ status: "unreadable" }),
  ]);
  return {
    ...(status?.lastRunAt ? { lastRunAt: status.lastRunAt } : {}),
    ...(status?.lastError ? { lastError: status.lastError } : {}),
    ...(status?.fromYear ? { fromYear: status.fromYear } : {}),
    filings,
    trades,
    paperFilings,
  };
}
