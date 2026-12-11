import "server-only";
import { listPoliticianTrades, listPots } from "@strategy-lab/db";
import { positionOf } from "@strategy-lab/shared";
import { getDb } from "../db";
import { pct } from "../format";
import { loadPortfolio } from "../holdings";
import { loadAdjusted } from "../prices";
import { loadAwards } from "../rsu";

/** Starter questions that don't depend on your data. */
export const GENERAL_STARTERS = [
  "How's the market doing, and which sectors are leading?",
  "Add up everything I own, retirement and stock awards included. Where is most of it?",
  "How spread out is my money, and how bad could a crash get for me?",
  "What have members of Congress been buying lately?",
  "Test this: buy SPY after it drops 10% in a month, sell after a 15% gain. Is it overfit?",
  "If I'd put $10,000 into NVDA at the start of 2020, what would it be worth now?",
  "Which S&P 500 stocks are steady climbers right now?",
];

const DAY = 86_400_000;

/**
 * Up to three questions built from what's going on in your data this week
 * (a big move in something you own, Congress trading it, a pot behind the
 * market, a vest coming up), then the general ones. Best effort: anything
 * that fails is skipped.
 */
export async function starterQuestions(): Promise<string[]> {
  const out: string[] = [];
  const db = getDb();
  const [pf, pots, awards] = await Promise.all([
    loadPortfolio().catch(() => null),
    listPots(db).catch(() => []),
    loadAwards().catch(() => null),
  ]);
  const owned = pf ? [...new Set(pf.rows.map((r) => r.holding.symbol))] : [];

  if (owned.length) {
    const series = await loadAdjusted(owned).catch(() => new Map());
    const moves = owned
      .map((s) => {
        const c = series.get(s)?.adj.c as number[] | undefined;
        if (!c || c.length < 6) return null;
        return { s, move: c[c.length - 1]! / c[c.length - 6]! - 1 };
      })
      .filter((x): x is { s: string; move: number } => x != null && Math.abs(x.move) >= 0.05)
      .sort((a, b) => Math.abs(b.move) - Math.abs(a.move));
    const big = moves[0];
    if (big)
      out.push(
        `${big.s} ${big.move < 0 ? "fell" : "rose"} ${pct(Math.abs(big.move), 0)} this week. What's going on, and what does it mean for me?`,
      );

    const since = new Date(Date.now() - 30 * DAY).toISOString().slice(0, 10);
    const trades = await listPoliticianTrades(db, { disclosedFrom: since, limit: 400 }).catch(
      () => [],
    );
    const hit = owned.find((s) => trades.some((t) => t.symbol === s));
    if (hit) out.push(`Members of Congress traded ${hit} recently. What did they do?`);

    const biggest = owned
      .map((s) => ({ s, w: positionOf(pf!, s)?.weight ?? 0 }))
      .sort((a, b) => b.w - a.w)[0];
    if (biggest && biggest.w >= 0.3 && out.length < 3)
      out.push(`${biggest.s} is a big part of my money. How risky is that?`);
  }

  const behind = pots.find(
    (p) =>
      p.status === "active" && p.latest && p.latest.totalReturn < p.latest.benchmarkReturn - 0.02,
  );
  if (behind && out.length < 3) out.push(`Why is my “${behind.name}” pot behind just holding SPY?`);

  const soon = awards?.grants
    .map((g) => ({ g, d: g.summary.daysToNext }))
    .filter((x) => x.d != null && x.d <= 45)
    .sort((a, b) => a.d! - b.d!)[0];
  if (soon && out.length < 3)
    out.push(
      `My ${soon.g.grant.symbol} shares vest in ${soon.d} days. How has ${soon.g.grant.symbol} been doing, and how much is riding on it?`,
    );

  return [...out.slice(0, 3), ...GENERAL_STARTERS].slice(0, 7);
}
