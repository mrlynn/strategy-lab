import type { Db, ObjectId } from "mongodb";
import type {
  BacktestRun,
  TickerSettings,
  GoalSettings,
  OnboardingFlags,
  DailySignals,
  Follow,
  Pot,
  Job,
  MyStock,
  JobType,
  ScreenerState,
  StockStats,
  Strategy,
  StrategyVersion,
  SymbolInfo,
  Trade,
} from "@strategy-lab/shared";

export const COLLECTIONS = {
  bars: "bars",
  corporateActions: "corporate_actions",
  dataSnapshots: "data_snapshots",
  strategies: "strategies",
  strategyVersions: "strategy_versions",
  jobs: "jobs",
  backtestRuns: "backtest_runs",
  trades: "trades",
  myStocks: "my_stocks",
  follows: "follows",
  dailySignals: "daily_signals",
  pots: "pots",
  appState: "app_state",
  symbolDirectory: "symbol_directory",
  stockStats: "stock_stats",
  stockProfiles: "stock_profiles",
  stockNotes: "stock_notes",
  priceAlerts: "price_alerts",
  chartDrawings: "chart_drawings",
  holdings: "holdings",
  brokerAccounts: "broker_accounts",
  holdingImports: "holding_imports",
  rsuGrants: "rsu_grants",
  taxSales: "tax_sales",
  taxBuys: "tax_buys",
  retirementAccounts: "retirement_accounts",
  retirementStatements: "retirement_statements",
  politicianFilings: "politician_filings",
  politicianTrades: "politician_trades",
  followedPoliticians: "followed_politicians",
  politicianProfiles: "politician_profiles",
  politicianPhotos: "politician_photos",
  stockLogos: "stock_logos",
  newsItems: "news_items",
  newsRollups: "news_rollups",
  newsSymbols: "news_symbols",
  secCompanies: "sec_companies",
  aiConversations: "ai_conversations",
  aiBriefings: "ai_briefings",
  aiUsage: "ai_usage",
  marketSeries: "market_series",
  marketCalendar: "market_calendar",
  alertEvents: "alert_events",
  dayTrades: "day_trades",
  sweeps: "sweeps",
} as const;

/** A daily bar. Prices are raw (unadjusted); adjustments are applied on read. */
export interface BarDoc {
  ts: Date;
  meta: { symbol: string };
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  source: string;
  ingestedAt: Date;
}

export interface CorporateActionDoc {
  _id?: ObjectId;
  symbol: string;
  exDate: Date;
  type: "split" | "dividend";
  /** Split ratio, e.g. 4 for a 4-for-1 split. */
  ratio?: number;
  /** Cash dividend per share. */
  amount?: number;
  /** When we learned of it. A run only applies actions known by its snapshot date. */
  knownAt: Date;
}

export interface DataSnapshotDoc {
  _id?: ObjectId;
  /** Everything ingested at or before this time belongs to the snapshot. */
  asOf: Date;
  source: string;
  symbols: string[];
  barsInserted: number;
  actionsInserted: number;
  warnings: string[];
}

export type StrategyDoc = Omit<Strategy, "_id"> & { _id: ObjectId };
export type StrategyVersionDoc = Omit<StrategyVersion, "_id" | "strategyId"> & {
  _id: ObjectId;
  strategyId: ObjectId;
};
export type BacktestRunDoc = Omit<
  BacktestRun,
  "_id" | "strategyId" | "strategyVersionId" | "jobId"
> & {
  _id: ObjectId;
  strategyId: ObjectId;
  strategyVersionId: ObjectId;
  jobId?: ObjectId;
  error?: string;
  finishedAt?: Date;
};
export type TradeDoc = Omit<Trade, "_id" | "runId"> & { _id?: ObjectId; runId: ObjectId };

export type MyStockDoc = MyStock & { _id?: ObjectId };

export type FollowDoc = Omit<Follow, "_id" | "strategyId" | "strategyVersionId"> & {
  _id: ObjectId;
  strategyId: ObjectId;
  strategyVersionId: ObjectId;
};

export type DailySignalsDoc = Omit<
  DailySignals,
  "_id" | "followId" | "strategyId" | "strategyVersionId"
> & {
  _id?: ObjectId;
  followId: ObjectId;
  strategyId: ObjectId;
  strategyVersionId: ObjectId;
};

export type PotDoc = Omit<Pot, "_id"> & { _id: ObjectId };

export type JobDoc<T extends JobType = JobType> = Omit<Job<T>, "_id"> & { _id: ObjectId };

export function jobsCollection(db: Db) {
  return db.collection<JobDoc>(COLLECTIONS.jobs);
}

export function barsCollection(db: Db) {
  return db.collection<BarDoc>(COLLECTIONS.bars);
}

export function corporateActionsCollection(db: Db) {
  return db.collection<CorporateActionDoc>(COLLECTIONS.corporateActions);
}

export function dataSnapshotsCollection(db: Db) {
  return db.collection<DataSnapshotDoc>(COLLECTIONS.dataSnapshots);
}

export function strategiesCollection(db: Db) {
  return db.collection<StrategyDoc>(COLLECTIONS.strategies);
}

export function strategyVersionsCollection(db: Db) {
  return db.collection<StrategyVersionDoc>(COLLECTIONS.strategyVersions);
}

export function backtestRunsCollection(db: Db) {
  return db.collection<BacktestRunDoc>(COLLECTIONS.backtestRuns);
}

export function tradesCollection(db: Db) {
  return db.collection<TradeDoc>(COLLECTIONS.trades);
}

export function myStocksCollection(db: Db) {
  return db.collection<MyStockDoc>(COLLECTIONS.myStocks);
}

export function followsCollection(db: Db) {
  return db.collection<FollowDoc>(COLLECTIONS.follows);
}

export function dailySignalsCollection(db: Db) {
  return db.collection<DailySignalsDoc>(COLLECTIONS.dailySignals);
}

export function potsCollection(db: Db) {
  return db.collection<PotDoc>(COLLECTIONS.pots);
}

/** Small app-wide settings, one document per concern (e.g. _id "onboarding"). */
export type AppStateDoc = { _id: string } & OnboardingFlags &
  ScreenerState & {
    ticker?: TickerSettings;
    settings?: unknown;
    goal?: GoalSettings;
    updatedAt?: Date;
  };

export function appStateCollection(db: Db) {
  return db.collection<AppStateDoc>(COLLECTIONS.appState);
}

/** Every US stock and fund ticker Alpaca lists, for the search box. */
export type SymbolDirectoryDoc = SymbolInfo & { _id?: ObjectId; updatedAt: Date };

export function symbolDirectoryCollection(db: Db) {
  return db.collection<SymbolDirectoryDoc>(COLLECTIONS.symbolDirectory);
}

/** Research and screener numbers, one document per symbol, recomputed after each refresh. */
export type StockStatsDoc = StockStats & { _id?: ObjectId; computedAt: Date };

export function stockStatsCollection(db: Db) {
  return db.collection<StockStatsDoc>(COLLECTIONS.stockStats);
}

/** Facts fetched for one ticker on demand: name, exchange and a description. */
export interface StockProfileDoc {
  _id?: ObjectId;
  symbol: string;
  name?: string;
  exchange?: string;
  /** "active" or "inactive" (no longer trading), from Alpaca. */
  status?: string;
  /** About the company, from Tiingo when a token is set. */
  description?: string;
  /** Set when Alpaca has never heard of the ticker. */
  notFound?: boolean;
  /** Why the last lookup failed, in plain words. */
  error?: string;
  updatedAt: Date;
}

export function stockProfilesCollection(db: Db) {
  return db.collection<StockProfileDoc>(COLLECTIONS.stockProfiles);
}
