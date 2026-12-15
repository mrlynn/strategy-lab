import type { CreateIndexesOptions, Db, IndexSpecification } from "mongodb";
import { COLLECTIONS } from "./collections";

interface IndexDef {
  key: IndexSpecification;
  options?: CreateIndexesOptions;
}

const INDEXES: Record<string, IndexDef[]> = {
  [COLLECTIONS.bars]: [{ key: { "meta.symbol": 1, ts: 1 } }],
  [COLLECTIONS.corporateActions]: [
    { key: { symbol: 1, exDate: 1, type: 1 }, options: { unique: true } },
  ],
  [COLLECTIONS.dataSnapshots]: [{ key: { asOf: -1 } }],
  [COLLECTIONS.strategies]: [{ key: { name: 1 }, options: { unique: true } }],
  [COLLECTIONS.strategyVersions]: [
    { key: { strategyId: 1, version: 1 }, options: { unique: true } },
    { key: { strategyId: 1, contentHash: 1 } },
  ],
  [COLLECTIONS.jobs]: [
    { key: { status: 1, createdAt: 1 } },
    { key: { status: 1, leaseUntil: 1 } },
    {
      key: { dedupeKey: 1 },
      options: { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } },
    },
  ],
  [COLLECTIONS.backtestRuns]: [
    { key: { strategyId: 1, createdAt: -1 } },
    { key: { createdAt: -1 } },
  ],
  [COLLECTIONS.trades]: [{ key: { runId: 1, "entry.date": 1 } }],
  [COLLECTIONS.sweeps]: [{ key: { strategyId: 1, createdAt: -1 } }, { key: { createdAt: -1 } }],
  [COLLECTIONS.myStocks]: [{ key: { symbol: 1 }, options: { unique: true } }],
  [COLLECTIONS.follows]: [{ key: { strategyVersionId: 1 }, options: { unique: true } }],
  [COLLECTIONS.dailySignals]: [
    { key: { followId: 1, asOf: 1 }, options: { unique: true } },
    { key: { asOf: -1 } },
  ],
  [COLLECTIONS.pots]: [{ key: { status: 1, createdAt: -1 } }],
  [COLLECTIONS.symbolDirectory]: [{ key: { symbol: 1 }, options: { unique: true } }],
  [COLLECTIONS.stockStats]: [{ key: { symbol: 1 }, options: { unique: true } }],
  [COLLECTIONS.stockProfiles]: [{ key: { symbol: 1 }, options: { unique: true } }],
  [COLLECTIONS.stockNotes]: [{ key: { symbol: 1, date: 1 } }],
  [COLLECTIONS.priceAlerts]: [{ key: { status: 1, symbol: 1 } }],
  [COLLECTIONS.chartDrawings]: [{ key: { symbol: 1, createdAt: 1 } }],
  [COLLECTIONS.alertEvents]: [
    { key: { at: -1 } },
    {
      key: { dedupeKey: 1 },
      options: { unique: true, partialFilterExpression: { dedupeKey: { $type: "string" } } },
    },
  ],
  [COLLECTIONS.dayTrades]: [{ key: { date: 1, time: 1 } }],
  [COLLECTIONS.holdings]: [
    { key: { account: 1, symbol: 1 }, options: { unique: true } },
    { key: { symbol: 1 } },
  ],
  [COLLECTIONS.brokerAccounts]: [{ key: { name: 1 }, options: { unique: true } }],
  [COLLECTIONS.holdingImports]: [{ key: { importedAt: -1 } }],
  [COLLECTIONS.rsuGrants]: [{ key: { symbol: 1 } }],
  [COLLECTIONS.taxSales]: [
    { key: { sold: 1 } },
    {
      key: { key: 1 },
      options: { unique: true, partialFilterExpression: { key: { $type: "string" } } },
    },
  ],
  [COLLECTIONS.taxBuys]: [
    { key: { symbol: 1, date: 1 } },
    {
      key: { key: 1 },
      options: { unique: true, partialFilterExpression: { key: { $type: "string" } } },
    },
  ],
  [COLLECTIONS.retirementAccounts]: [{ key: { name: 1 } }],
  [COLLECTIONS.retirementStatements]: [
    { key: { accountId: 1, asOf: 1 }, options: { unique: true } },
  ],
  [COLLECTIONS.politicianFilings]: [
    { key: { chamber: 1 } },
    { key: { memberKey: 1, disclosedDate: -1 } },
    { key: { disclosedDate: -1 } },
  ],
  [COLLECTIONS.politicianTrades]: [
    { key: { disclosedDate: -1, tradeDate: -1 } },
    { key: { memberKey: 1, disclosedDate: -1 } },
    { key: { symbol: 1, disclosedDate: -1 } },
    { key: { filingId: 1 } },
    { key: { party: 1, disclosedDate: -1 } },
    { key: { chamber: 1, disclosedDate: -1 } },
    { key: { type: 1, disclosedDate: -1 } },
    { key: { amountMin: -1, disclosedDate: -1 } },
    { key: { lateDays: -1, disclosedDate: -1 } },
    { key: { tradeDate: -1 } },
  ],
  [COLLECTIONS.politicianProfiles]: [{ key: { party: 1 } }],
  [COLLECTIONS.followedPoliticians]: [{ key: { memberKey: 1 }, options: { unique: true } }],
  [COLLECTIONS.newsItems]: [
    { key: { symbols: 1, publishedAt: -1 } },
    { key: { publishedAt: -1 } },
    { key: { kind: 1, publishedAt: -1 } },
  ],
  [COLLECTIONS.newsRollups]: [],
  [COLLECTIONS.newsSymbols]: [],
  [COLLECTIONS.secCompanies]: [{ key: { cik: 1 } }],
  [COLLECTIONS.aiConversations]: [{ key: { updatedAt: -1 } }],
  [COLLECTIONS.aiBriefings]: [],
  [COLLECTIONS.aiUsage]: [],
  [COLLECTIONS.marketSeries]: [],
  [COLLECTIONS.marketCalendar]: [],
};

export interface SetupReport {
  created: string[];
  existing: string[];
}

/**
 * Create every collection and index. Safe to run repeatedly: existing
 * collections are left alone and createIndex is a no-op for identical indexes.
 */
export async function ensureCollections(db: Db): Promise<SetupReport> {
  const existingNames = new Set(
    (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name),
  );
  const report: SetupReport = { created: [], existing: [] };

  for (const name of Object.values(COLLECTIONS)) {
    if (existingNames.has(name)) {
      report.existing.push(name);
      continue;
    }
    if (name === COLLECTIONS.bars) {
      // Daily bars: "hours" granularity buckets roughly a month per symbol.
      await db.createCollection(name, {
        timeseries: { timeField: "ts", metaField: "meta", granularity: "hours" },
      });
    } else {
      await db.createCollection(name);
    }
    report.created.push(name);
  }

  for (const [name, defs] of Object.entries(INDEXES)) {
    for (const def of defs) {
      await db.collection(name).createIndex(def.key, def.options ?? {});
    }
  }
  return report;
}
