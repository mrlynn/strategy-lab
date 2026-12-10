import "server-only";
import { listRetirementAccounts, listRetirementStatements, loadBars } from "@strategy-lab/db";
import {
  daysBetween,
  indexStandIn,
  segmentRate,
  type RetirementAccount,
  type RetirementPosition,
  type RetirementStatement,
  type Segment,
} from "@strategy-lab/shared";
import { getDb } from "./db";
import { latestPrices } from "./holdings";
import { nyDate } from "./ny";

export interface SegmentView {
  position: RetirementPosition;
  segment: Segment;
  /** How the index has moved since the segment started, judged by a fund that tracks it. */
  standIn: {
    symbol: string;
    startDate: string;
    startClose: number;
    date: string;
    close: number;
    move: number;
    /** What the segment would credit if it ended at this level (not what it's worth today). */
    ifEndedNow: number | null;
  } | null;
  daysLeft: number | null;
}

export interface FundView {
  position: RetirementPosition;
  /** Shares × latest close, when the lab has prices. */
  valueNow: number | null;
  price: number | null;
  priceDate: string | null;
}

export interface AccountView {
  account: RetirementAccount;
  statements: RetirementStatement[];
  latest: RetirementStatement | null;
  /** The latest statement's value, with ticker funds moved to today's prices. */
  valueNow: number | null;
  valueDate: string | null;
  /** True when some funds were repriced from stored closes. */
  repriced: boolean;
  segments: SegmentView[];
  funds: FundView[];
  others: RetirementPosition[];
  /** Days since the latest statement date. */
  age: number | null;
}

export interface RetirementView {
  accounts: AccountView[];
  total: number;
  /** One point per statement date: each account's latest value on or before it. */
  history: { date: string; total: number; byAccount: Record<string, number | null> }[];
  today: string;
}

async function standInMoves(
  needs: { symbol: string; from: string }[],
): Promise<Map<string, { startDate: string; startClose: number; date: string; close: number }>> {
  const out = new Map<
    string,
    { startDate: string; startClose: number; date: string; close: number }
  >();
  if (!needs.length) return out;
  const today = nyDate();
  const earliest = needs.map((n) => n.from).sort()[0]!;
  const symbols = [...new Set(needs.map((n) => n.symbol))];
  const bars = await loadBars(getDb(), symbols, { from: earliest, to: today }, new Date());
  for (const n of needs) {
    const list = bars[n.symbol] ?? [];
    // The close on the start date, or the first trading day after it.
    const first = list.find((b) => b.date >= n.from);
    const last = list.at(-1);
    if (!first || !last || first.c <= 0) continue;
    out.set(`${n.symbol}:${n.from}`, {
      startDate: first.date,
      startClose: first.c,
      date: last.date,
      close: last.c,
    });
  }
  return out;
}

/** Every retirement account, valued as of its latest statement (funds with tickers as of today). */
export async function loadRetirement(): Promise<RetirementView> {
  const db = getDb();
  const [accounts, statements] = await Promise.all([
    listRetirementAccounts(db),
    listRetirementStatements(db),
  ]);
  const today = nyDate();
  const byAccount = new Map<string, RetirementStatement[]>();
  for (const s of statements)
    byAccount.set(s.accountId, [...(byAccount.get(s.accountId) ?? []), s]);

  const latestOf = (id: string) => byAccount.get(id)?.at(-1) ?? null;
  const fundSymbols = accounts.flatMap(
    (a) =>
      latestOf(a.id)
        ?.positions.filter((p) => p.symbol && p.shares)
        .map((p) => p.symbol!) ?? [],
  );
  const segNeeds = accounts.flatMap(
    (a) =>
      latestOf(a.id)
        ?.positions.filter((p) => p.segment?.startDate && indexStandIn(p.segment.index))
        .map((p) => ({ symbol: indexStandIn(p.segment!.index)!, from: p.segment!.startDate! })) ??
      [],
  );
  const [prices, moves] = await Promise.all([latestPrices(fundSymbols), standInMoves(segNeeds)]);

  const views: AccountView[] = accounts.map((account) => {
    const list = byAccount.get(account.id) ?? [];
    const latest = list.at(-1) ?? null;
    const segments: SegmentView[] = [];
    const funds: FundView[] = [];
    const others: RetirementPosition[] = [];
    let valueNow = latest?.value ?? null;
    let valueDate = latest?.asOf ?? null;
    let repriced = false;
    for (const p of latest?.positions ?? []) {
      if (p.segment) {
        const sym = indexStandIn(p.segment.index);
        const m = sym && p.segment.startDate ? moves.get(`${sym}:${p.segment.startDate}`) : null;
        const move = m ? m.close / m.startClose - 1 : null;
        segments.push({
          position: p,
          segment: p.segment,
          standIn:
            m && sym && move != null
              ? { symbol: sym, ...m, move, ifEndedNow: segmentRate(p.segment, move) }
              : null,
          daysLeft: p.segment.maturity ? Math.max(0, daysBetween(today, p.segment.maturity)) : null,
        });
      } else if (p.symbol && p.shares) {
        const pr = prices.get(p.symbol);
        // Only reprice from closes newer than the statement.
        const fresh = pr && latest && pr.date > latest.asOf ? pr : null;
        const now = fresh ? fresh.close * p.shares : null;
        if (now != null && valueNow != null) {
          valueNow += now - p.value;
          repriced = true;
          if (!valueDate || fresh!.date > valueDate) valueDate = fresh!.date;
        }
        funds.push({
          position: p,
          valueNow: now,
          price: fresh?.close ?? null,
          priceDate: fresh?.date ?? null,
        });
      } else if (p.kind === "fund") {
        funds.push({ position: p, valueNow: null, price: null, priceDate: null });
      } else others.push(p);
    }
    return {
      account,
      statements: list,
      latest,
      valueNow,
      valueDate,
      repriced,
      segments,
      funds,
      others,
      age: latest ? daysBetween(latest.asOf, today) : null,
    };
  });

  const dates = [...new Set(statements.map((s) => s.asOf))].sort();
  const history = dates.map((date) => {
    const by: Record<string, number | null> = {};
    let total = 0;
    for (const a of accounts) {
      const s = (byAccount.get(a.id) ?? []).filter((x) => x.asOf <= date).at(-1);
      by[a.id] = s ? s.value : null;
      total += s?.value ?? 0;
    }
    return { date, total, byAccount: by };
  });

  return {
    accounts: views,
    total: views.reduce((s, v) => s + (v.valueNow ?? 0), 0),
    history,
    today,
  };
}
