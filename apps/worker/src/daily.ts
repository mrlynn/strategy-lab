import type { Db } from "mongodb";
import {
  addAlertEvent,
  checkAlerts,
  getStrategyVersion,
  listFollows,
  listPots,
  loadBars,
  loadCorporateActions,
  longTermSymbols,
  saveDailySignals,
  savePotSnapshot,
  type FollowDoc,
  type PotDoc,
} from "@strategy-lab/db";
import { ruleTrust, runBacktest, signalRows, type CopyResult } from "@strategy-lab/engine";
import type {
  BacktestResult,
  PotOrder,
  PotPosition,
  PotSnapshot,
  PotTrade,
  SignalRow,
  StrategySpec,
} from "@strategy-lab/shared";
import { runCopySleeve } from "./politicians/copy";
import { nyClock } from "./schedule";

const POT_BENCHMARK = "SPY";

export async function loadFor(db: Db, spec: StrategySpec, now: Date, extra: string[] = []) {
  if (spec.universe.type !== "symbols")
    throw new Error("Only symbol-list universes are supported.");
  const symbols = [...new Set([...spec.universe.symbols, spec.benchmark, ...extra])];
  const bars = await loadBars(db, symbols, { to: nyClock(now).date }, now);
  const actions = await loadCorporateActions(db, symbols, now);
  let first: string | null = null;
  let last: string | null = null;
  for (const s of spec.universe.symbols) {
    const b = bars[s];
    if (!b?.length) continue;
    if (!first || b[0]!.date < first) first = b[0]!.date;
    if (!last || b.at(-1)!.date > last) last = b.at(-1)!.date;
  }
  return { bars, actions, first, last };
}

/**
 * One pop-up (and, if switched on, one phone message) per rule per evening
 * when it says buy or sell. Long-term holdings are left out: their signals are
 * for information only.
 */
export async function addSignalEvent(
  db: Db,
  follow: Pick<FollowDoc, "_id" | "name">,
  asOf: string,
  rows: SignalRow[],
  now: Date,
): Promise<boolean> {
  // Old prices (a first look at a new rule, a long gap) aren't news.
  if (now.getTime() - Date.parse(`${asOf}T21:00:00Z`) > 4 * 86_400_000) return false;
  const moves = rows.filter((r) => (r.action === "buy" || r.action === "sell") && !r.longTerm);
  if (!moves.length) return false;
  const buys = moves.filter((r) => r.action === "buy").map((r) => r.symbol);
  const sells = moves.filter((r) => r.action === "sell").map((r) => r.symbol);
  const list = (xs: string[]) =>
    xs.length <= 4 ? xs.join(", ") : `${xs.slice(0, 4).join(", ")} and ${xs.length - 4} more`;
  const parts = [buys.length ? `buy ${list(buys)}` : "", sells.length ? `sell ${list(sells)}` : ""]
    .filter(Boolean)
    .join(", ");
  return addAlertEvent(db, {
    kind: "signal",
    ...(moves.length === 1 ? { symbol: moves[0]!.symbol } : {}),
    title: `"${follow.name}" says ${parts} at the next open`,
    body: "From the evening update on the Today page. It's what your rules say, not advice.",
    href: "/today",
    dedupeKey: `signal:${follow._id.toHexString()}:${asOf}`,
    at: now,
  });
}

/**
 * Replays a followed strategy over all stored history up to the latest close
 * and saves what it says for each ticker now, plus its test-period record.
 */
export async function computeFollowSignals(db: Db, follow: FollowDoc, now: Date = new Date()) {
  const version = await getStrategyVersion(db, follow.strategyVersionId);
  if (!version) throw new Error("The followed strategy version no longer exists.");
  const spec = version.spec;
  const { bars, actions, first, last } = await loadFor(db, spec, now);
  if (!first || !last) throw new Error("No stored prices for this strategy's tickers yet.");
  const result = runBacktest({
    spec,
    bars,
    actions,
    range: { start: first, end: last },
    forward: true,
  });
  const rows = signalRows(spec, result, await longTermSymbols(db));
  const asOf = result.endState!.asOf;
  await saveDailySignals(db, {
    followId: follow._id,
    strategyId: follow.strategyId,
    strategyVersionId: follow.strategyVersionId,
    strategyVersion: follow.strategyVersion,
    name: follow.name,
    asOf: result.endState!.asOf,
    computedAt: now,
    trust: ruleTrust(result),
    rows,
  });
  await addSignalEvent(db, follow, asOf, rows, now);
  return { asOf, rows: rows.length };
}

/**
 * Runs each of the pot's strategies forward from the pot's start date (older
 * prices are only used to warm up indicators), then adds the sleeves together.
 * Because stored prices never change, the same evening always gives the same
 * answer, and earlier days are never rewritten by later ones.
 */
export async function computePot(
  db: Db,
  pot: PotDoc,
  now: Date = new Date(),
): Promise<PotSnapshot> {
  const results: SleeveOutcome[] = [];
  const notes: string[] = [];
  for (const sleeve of pot.sleeves) {
    const capital = (pot.amount * sleeve.weight) / 100;
    if (sleeve.copy) {
      const r = await runCopySleeve(db, sleeve.copy, capital, pot.startDate, now);
      results.push(r ? fromCopy(sleeve.name, capital, r) : idle(sleeve.name, capital));
      if (r) for (const n of r.notes.slice(0, 5)) notes.push(`${sleeve.name}: ${n}`);
      continue;
    }
    const version = await getStrategyVersion(db, sleeve.strategyVersionId);
    if (!version) {
      notes.push(`${sleeve.name}: its strategy version was deleted, so it holds cash.`);
      results.push(idle(sleeve.name, capital));
      continue;
    }
    const spec: StrategySpec = {
      ...version.spec,
      portfolio: { ...version.spec.portfolio, initialCapital: capital },
      benchmark: POT_BENCHMARK,
    };
    const { bars, actions, last } = await loadFor(db, spec, now);
    if (!last || last < pot.startDate) {
      results.push(idle(sleeve.name, capital));
      continue;
    }
    const result = runBacktest({
      spec,
      bars,
      actions,
      range: { start: pot.startDate, end: last },
      forward: true,
    });
    results.push(fromBacktest(sleeve.name, capital, result));
    for (const n of result.notes)
      if (n.kind === "orderCut" || n.kind === "orderCancelled")
        notes.push(`${sleeve.name}: ${n.message}`);
  }

  // Add the sleeves up day by day. A sleeve with no data yet counts as cash.
  const dates = [...new Set(results.flatMap((r) => r.curve.map((e) => e.date)))].sort();
  const curve = dates.map((date) => {
    let equity = 0;
    let benchmark = 0;
    for (const r of results) {
      const p = [...r.curve].reverse().find((e) => e.date <= date);
      equity += p ? p.equity : r.capital;
      benchmark += p ? p.benchmark : r.capital;
    }
    return { date, equity, benchmark };
  });
  const dd = (xs: number[]) => {
    let peak = -Infinity;
    let worst = 0;
    for (const x of xs) {
      peak = Math.max(peak, x);
      worst = Math.min(worst, x / peak - 1);
    }
    return worst;
  };

  const trades = results.flatMap((r) => r.trades);
  trades.sort((a, b) => (a.exitDate < b.exitDate ? 1 : -1));
  const lastPoint = curve.at(-1);
  const value = lastPoint?.equity ?? pot.amount;
  const benchmarkValue = lastPoint?.benchmark ?? pot.amount;
  return {
    asOf: lastPoint?.date ?? pot.startDate,
    computedAt: now,
    firstDay: curve[0]?.date ?? null,
    value,
    cash: results.reduce((a, r) => a + r.cash, 0),
    benchmarkValue,
    totalReturn: value / pot.amount - 1,
    benchmarkReturn: benchmarkValue / pot.amount - 1,
    maxDrawdown: dd([pot.amount, ...curve.map((c) => c.equity)]),
    benchmarkMaxDrawdown: dd([pot.amount, ...curve.map((c) => c.benchmark)]),
    costsPaid: results.reduce((a, r) => a + r.costs, 0),
    tradeCount: trades.length,
    positions: results.flatMap((r) => r.positions),
    orders: results.flatMap((r) => r.orders),
    recentTrades: trades.slice(0, 50),
    curve,
    sleeves: results.map((r) => ({
      name: r.name,
      start: r.capital,
      value: r.curve.at(-1)?.equity ?? r.capital,
    })),
    notes: notes.slice(-20),
  };
}

/** One pot share's result in a common shape, whether it ran rules or copied trades. */
interface SleeveOutcome {
  name: string;
  capital: number;
  curve: { date: string; equity: number; benchmark: number }[];
  cash: number;
  costs: number;
  positions: PotPosition[];
  orders: PotOrder[];
  trades: PotTrade[];
}

const idle = (name: string, capital: number): SleeveOutcome => ({
  name,
  capital,
  curve: [],
  cash: capital,
  costs: 0,
  positions: [],
  orders: [],
  trades: [],
});

function fromBacktest(name: string, capital: number, r: BacktestResult): SleeveOutcome {
  const end = r.endState;
  let costs = 0;
  const trades: PotTrade[] = [];
  for (const t of r.trades) {
    costs +=
      t.entry.commission + t.entry.slippage + (t.exit ? t.exit.commission + t.exit.slippage : 0);
    if (!t.exit) continue;
    trades.push({
      sleeve: name,
      symbol: t.symbol,
      entryDate: t.entry.date,
      entryPrice: t.entry.price,
      exitDate: t.exit.date,
      exitPrice: t.exit.price,
      reason: t.exit.reason,
      pnl: t.pnl,
      pnlPct: t.pnlPct,
    });
  }
  return {
    name,
    capital,
    curve: r.equity.map((e) => ({ date: e.date, equity: e.equity, benchmark: e.benchmark })),
    cash: end ? end.cash : capital,
    costs,
    positions: end?.positions.map((p) => ({ ...p, sleeve: name })) ?? [],
    orders: end?.orders.map((o) => ({ ...o, sleeve: name })) ?? [],
    trades,
  };
}

function fromCopy(name: string, capital: number, r: CopyResult): SleeveOutcome {
  const lastDate = r.end;
  return {
    name,
    capital,
    curve: r.curve,
    cash: r.cash,
    costs: r.costsPaid,
    positions: r.positions.map((p) => ({
      sleeve: name,
      symbol: p.symbol,
      shares: p.shares,
      entryDate: p.firstBought,
      entryPrice: p.cost / p.shares,
      lastDate,
      lastClose: p.lastPrice,
      value: p.value,
      pnl: p.value - p.cost,
      pnlPct: p.value / p.cost - 1,
      barsHeld: 0,
    })),
    orders: r.pending.map((o) => ({
      sleeve: name,
      side: o.side,
      symbol: o.symbol,
      signalDate: o.signalDate,
      shares: 0,
      why:
        o.side === "buy"
          ? "A purchase they reported; copied at the next open."
          : "A sale they reported; copied at the next open.",
    })),
    trades: r.roundTrips.map((t) => ({
      sleeve: name,
      symbol: t.symbol,
      entryDate: t.entryDate,
      entryPrice: t.entryPrice,
      exitDate: t.exitDate,
      exitPrice: t.exitPrice,
      reason: "rule",
      pnl: t.pnl,
      pnlPct: t.pnlPct,
    })),
  };
}

export interface DailyUpdateReport {
  follows: { name: string; asOf?: string; error?: string }[];
  pots: { name: string; asOf?: string; error?: string }[];
  /** Price alerts set off by the latest closes. */
  alerts?: { symbol: string; direction: string; price: number; date?: string }[];
}

/** Refreshes the Today page and every active pot. One failure doesn't stop the rest. */
export async function dailyUpdate(
  db: Db,
  opts: {
    followIds?: string[];
    potIds?: string[];
    now?: Date;
    onProgress?: (p: number, m: string) => Promise<void> | void;
  } = {},
): Promise<DailyUpdateReport> {
  const now = opts.now ?? new Date();
  const only = (ids?: string[]) => (ids ? new Set(ids) : null);
  const fIds = only(opts.followIds);
  const pIds = only(opts.potIds);
  const follows = (await listFollows(db)).filter((f) => !fIds || fIds.has(f._id.toHexString()));
  const pots = (await listPots(db)).filter(
    (p) => p.status === "active" && (!pIds || pIds.has(p._id.toHexString())),
  );
  const total = follows.length + pots.length || 1;
  let done = 0;
  const report: DailyUpdateReport = { follows: [], pots: [] };
  for (const f of follows) {
    await opts.onProgress?.((100 * done++) / total, `Reading ${f.name}`);
    try {
      const r = await computeFollowSignals(db, f, now);
      report.follows.push({ name: f.name, asOf: r.asOf });
    } catch (e) {
      report.follows.push({ name: f.name, error: e instanceof Error ? e.message : String(e) });
    }
  }
  for (const p of pots) {
    await opts.onProgress?.((100 * done++) / total, `Updating pot ${p.name}`);
    try {
      const snap = await computePot(db, p, now);
      await savePotSnapshot(db, p._id, snap);
      report.pots.push({ name: p.name, asOf: snap.asOf });
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await savePotSnapshot(db, p._id, null, message);
      report.pots.push({ name: p.name, error: message });
    }
  }
  const fired = await checkAlerts(db, now);
  if (fired.length)
    report.alerts = fired.map((a) => ({
      symbol: a.symbol,
      direction: a.direction,
      price: a.price,
      ...(a.triggeredDate ? { date: a.triggeredDate } : {}),
    }));
  await opts.onProgress?.(100, `${follows.length} rules, ${pots.length} pots updated`);
  return report;
}
