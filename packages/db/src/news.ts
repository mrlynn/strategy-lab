import type { AnyBulkWriteOperation, Db, Filter } from "mongodb";
import {
  DEFAULT_SETTINGS,
  type Leaning,
  type NewsAnalysis,
  type NewsItem,
  type NewsKind,
  type NewsRollup,
  type NewsSettings,
} from "@strategy-lab/shared";
import { appStateCollection, COLLECTIONS, myStocksCollection } from "./collections";
import { activeAlertSymbols } from "./watch";
import { savedTickerSymbols } from "./ticker";
import { listFollowedPoliticians, politicianTradesCollection } from "./politicians";

export type NewsItemDoc = NewsItem;
export type NewsRollupDoc = NewsRollup;

/** When each ticker's news was last fetched. */
export interface NewsSymbolDoc {
  _id: string;
  fetchedAt?: Date;
  /** Last on-demand look with the longer history and politician windows. */
  deepAt?: Date;
  /** The SEC's id for the company; 0 when the SEC doesn't list it (funds). */
  cik?: number;
  companyName?: string;
  error?: string;
}

export interface SecCompanyDoc {
  _id: string; // ticker
  cik: number;
  title: string;
  updatedAt: Date;
}

export const newsItemsCollection = (db: Db) => db.collection<NewsItemDoc>(COLLECTIONS.newsItems);
export const newsRollupsCollection = (db: Db) =>
  db.collection<NewsRollupDoc>(COLLECTIONS.newsRollups);
export const newsSymbolsCollection = (db: Db) =>
  db.collection<NewsSymbolDoc>(COLLECTIONS.newsSymbols);
export const secCompaniesCollection = (db: Db) =>
  db.collection<SecCompanyDoc>(COLLECTIONS.secCompanies);

/**
 * Saves fetched items. Text and tickers are refreshed; the AI's reading of an
 * item is kept. Returns how many were new.
 */
export async function upsertNewsItems(
  db: Db,
  items: readonly Omit<NewsItem, "fetchedAt" | "ai" | "aiError">[],
  now = new Date(),
): Promise<number> {
  if (!items.length) return 0;
  const ops: AnyBulkWriteOperation<NewsItemDoc>[] = items.map((it) => {
    const { _id, symbols, ...rest } = it;
    return {
      updateOne: {
        filter: { _id },
        update: {
          $set: rest,
          $addToSet: { symbols: { $each: symbols } },
          $setOnInsert: { fetchedAt: now },
        },
        upsert: true,
      },
    };
  });
  const res = await newsItemsCollection(db).bulkWrite(ops, { ordered: false });
  return res.upsertedCount;
}

export interface NewsQuery {
  symbols?: readonly string[];
  kinds?: readonly NewsKind[];
  from?: Date;
  to?: Date;
  /** Only items the AI read as this, for any of the symbols. */
  leaning?: Leaning;
  /** Hide passing mentions and roundups (once the AI has read them). */
  aboutOnly?: boolean;
  limit?: number;
  skip?: number;
}

function newsFilter(q: NewsQuery): Filter<NewsItemDoc> {
  const f: Filter<NewsItemDoc> = {};
  if (q.symbols) f.symbols = { $in: [...q.symbols] };
  if (q.kinds?.length) f.kind = { $in: [...q.kinds] };
  if (q.from || q.to)
    f.publishedAt = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) };
  if (q.leaning)
    f["ai.impacts"] = {
      $elemMatch: {
        leaning: q.leaning,
        ...(q.symbols ? { symbol: { $in: [...q.symbols] } } : {}),
      },
    };
  if (q.aboutOnly) f["ai.aboutTheCompany"] = { $ne: false };
  return f;
}

/** Newest first. Bodies are left out (they're only for the AI). */
export async function listNews(db: Db, q: NewsQuery = {}): Promise<NewsItemDoc[]> {
  const cur = newsItemsCollection(db)
    .find(newsFilter(q), { projection: { body: 0 } })
    .sort({ publishedAt: -1, _id: 1 });
  if (q.skip) cur.skip(q.skip);
  cur.limit(q.limit ?? 50);
  return cur.toArray();
}

export async function countNews(db: Db, q: NewsQuery = {}): Promise<number> {
  return newsItemsCollection(db).countDocuments(newsFilter(q));
}

/** Items for a ticker the AI hasn't read (or read with an older prompt), newest first. */
export async function newsToAnalyze(
  db: Db,
  symbol: string,
  opts: { since: Date; limit: number; promptVersion: number; ids?: readonly string[] },
): Promise<NewsItemDoc[]> {
  const f: Filter<NewsItemDoc> = {
    symbols: symbol,
    publishedAt: { $gte: opts.since },
    // Insider awards and tax lines don't need reading; buys and sells do.
    $or: [{ kind: { $ne: "insider" } }, { "filing.insider.code": { $in: ["P", "S"] } }],
    $and: [
      {
        $or: [{ ai: { $exists: false } }, { "ai.promptVersion": { $lt: opts.promptVersion } }],
      },
    ],
  };
  if (opts.ids) f._id = { $in: [...opts.ids] };
  return newsItemsCollection(db).find(f).sort({ publishedAt: -1 }).limit(opts.limit).toArray();
}

export async function saveNewsAnalysis(db: Db, id: string, ai: NewsAnalysis): Promise<void> {
  await newsItemsCollection(db).updateOne({ _id: id }, { $set: { ai }, $unset: { aiError: "" } });
}

export async function saveNewsAnalysisError(db: Db, id: string, error: string): Promise<void> {
  await newsItemsCollection(db).updateOne({ _id: id }, { $set: { aiError: error.slice(0, 300) } });
}

export async function getNewsItem(db: Db, id: string): Promise<NewsItemDoc | null> {
  return newsItemsCollection(db).findOne({ _id: id });
}

export async function getNewsItems(db: Db, ids: readonly string[]): Promise<NewsItemDoc[]> {
  if (!ids.length) return [];
  return newsItemsCollection(db)
    .find({ _id: { $in: [...ids] } }, { projection: { body: 0 } })
    .toArray();
}

export async function getNewsRollup(db: Db, symbol: string): Promise<NewsRollupDoc | null> {
  return newsRollupsCollection(db).findOne({ _id: symbol.toUpperCase() });
}

export async function listNewsRollups(
  db: Db,
  symbols: readonly string[],
): Promise<NewsRollupDoc[]> {
  return newsRollupsCollection(db)
    .find({ _id: { $in: [...symbols] } })
    .toArray();
}

export async function saveNewsRollup(db: Db, rollup: NewsRollupDoc): Promise<void> {
  await newsRollupsCollection(db).replaceOne({ _id: rollup._id }, rollup, { upsert: true });
}

export async function getNewsSymbol(db: Db, symbol: string): Promise<NewsSymbolDoc | null> {
  return newsSymbolsCollection(db).findOne({ _id: symbol.toUpperCase() });
}

export async function updateNewsSymbol(
  db: Db,
  symbol: string,
  set: Partial<Omit<NewsSymbolDoc, "_id">>,
): Promise<void> {
  const unset = set.error === undefined ? { error: "" as const } : undefined;
  await newsSymbolsCollection(db).updateOne(
    { _id: symbol },
    { $set: set, ...(unset ? { $unset: unset } : {}) },
    { upsert: true },
  );
}

// ---------- SEC company list ----------

export async function saveSecCompanies(
  db: Db,
  list: readonly { cik: number; ticker: string; title: string }[],
  now = new Date(),
): Promise<void> {
  if (!list.length) return;
  const col = secCompaniesCollection(db);
  const seen = new Set<string>();
  const ops: AnyBulkWriteOperation<SecCompanyDoc>[] = [];
  for (const c of list) {
    if (seen.has(c.ticker)) continue; // first listing wins (the SEC lists the main class first)
    seen.add(c.ticker);
    ops.push({
      replaceOne: {
        filter: { _id: c.ticker },
        replacement: { cik: c.cik, title: c.title, updatedAt: now },
        upsert: true,
      },
    });
  }
  await col.bulkWrite(ops, { ordered: false });
}

export async function secCompaniesUpdatedAt(db: Db): Promise<Date | null> {
  const d = await secCompaniesCollection(db).findOne({}, { sort: { updatedAt: -1 } });
  return d?.updatedAt ?? null;
}

export async function getSecCompany(db: Db, ticker: string): Promise<SecCompanyDoc | null> {
  const t = ticker.toUpperCase();
  return (
    (await secCompaniesCollection(db).findOne({ _id: t })) ??
    // Class shares are listed with a dash at the SEC (BRK-B), with a dot elsewhere.
    (await secCompaniesCollection(db).findOne({ _id: t.replace(".", "-") }))
  );
}

// ---------- Which tickers get news ----------

interface NewsStatusDoc {
  _id: "news";
  lastRunAt?: Date;
  lastError?: string;
  lastReport?: unknown;
}

export async function setNewsStatus(db: Db, set: Omit<NewsStatusDoc, "_id">): Promise<void> {
  await appStateCollection(db).updateOne(
    { _id: "news" },
    { $set: set as Record<string, unknown> },
    { upsert: true },
  );
}

export async function newsStatus(db: Db): Promise<Omit<NewsStatusDoc, "_id"> | null> {
  return (await appStateCollection(db).findOne({ _id: "news" })) as NewsStatusDoc | null;
}

/**
 * Tickers whose news is fetched every evening: My stocks, what you own,
 * stock awards, price alerts, the ticker strip, and what the politicians you
 * follow bought in the last four months. Funds are kept (they have news too).
 */
export async function followedNewsSymbols(
  db: Db,
  now = new Date(),
  include: NewsSettings["include"] = DEFAULT_SETTINGS.news.include,
): Promise<string[]> {
  const since = new Date(now.getTime() - 120 * 86_400_000).toISOString().slice(0, 10);
  const none = Promise.resolve([] as (string | undefined)[]);
  const followed = include.politicians
    ? (await listFollowedPoliticians(db)).map((p) => p.memberKey)
    : [];
  const [mine, owned, awards, alerts, ticker, politician] = await Promise.all([
    include.myStocks ? myStocksCollection(db).distinct("symbol", {}) : none,
    include.holdings ? db.collection(COLLECTIONS.holdings).distinct("symbol", {}) : none,
    include.awards ? db.collection(COLLECTIONS.rsuGrants).distinct("symbol", {}) : none,
    include.alerts ? activeAlertSymbols(db) : none,
    include.ticker ? savedTickerSymbols(db) : none,
    followed.length
      ? politicianTradesCollection(db).distinct("symbol", {
          memberKey: { $in: followed },
          copyable: true,
          disclosedDate: { $gte: since },
        })
      : none,
  ]);
  const all = [...mine, ...owned, ...awards, ...alerts, ...ticker, ...politician].filter(
    (s): s is string => typeof s === "string" && /^[A-Z][A-Z.]{0,6}$/.test(s),
  );
  return [...new Set(all)].sort();
}

/** Forget every AI reading and roll-up, so the AI reads the news afresh on the next check. */
export async function clearNewsReadings(db: Db): Promise<{ items: number; rollups: number }> {
  const [items, rollups] = await Promise.all([
    newsItemsCollection(db).updateMany(
      { $or: [{ ai: { $exists: true } }, { aiError: { $exists: true } }] },
      { $unset: { ai: "", aiError: "" } },
    ),
    db.collection(COLLECTIONS.newsRollups).deleteMany({}),
  ]);
  return { items: items.modifiedCount, rollups: rollups.deletedCount };
}

/** How many tickers each group on Settings > News would add. */
export async function newsIncludeCounts(
  db: Db,
): Promise<Record<keyof NewsSettings["include"], number>> {
  const [mine, owned, awards, alerts, ticker, followed] = await Promise.all([
    myStocksCollection(db).distinct("symbol", {}),
    db.collection(COLLECTIONS.holdings).distinct("symbol", {}),
    db.collection(COLLECTIONS.rsuGrants).distinct("symbol", {}),
    activeAlertSymbols(db),
    savedTickerSymbols(db),
    listFollowedPoliticians(db),
  ]);
  return {
    myStocks: mine.length,
    holdings: owned.length,
    awards: awards.length,
    alerts: alerts.length,
    ticker: ticker.length,
    politicians: followed.length,
  };
}
