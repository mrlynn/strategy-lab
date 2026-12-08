import "server-only";
import { buyCheck, type BuyCheck } from "@strategy-lab/engine";
import { positionOf } from "@strategy-lab/shared";
import { loadPortfolio } from "./holdings";
import { loadAdjusted } from "./prices";
import { loadAwards } from "./rsu";
import { ETF_NAMES } from "./format";
import { fitNotes, summaryNotes, type Note } from "./buy-check-notes";

export interface Exposure {
  symbol: string;
  /** Value of shares you own now. */
  owned: number;
  /** Value of unvested award shares at today's price. */
  unvested: number;
  /** Including this purchase, if it's this symbol. */
  buying: number;
  /** Share of everything (owned + unvested + this purchase). */
  share: number;
}

export interface Related {
  symbol: string;
  /** -1..1 over the past year of daily moves. */
  correlation: number;
  why: "own" | "award" | "both";
}

export interface PortfolioFit {
  hasHoldings: boolean;
  hasAwards: boolean;
  /** Value of what you own now (not counting cash). */
  invested: number;
  cash: number;
  existing: { shares: number; value: number | null } | null;
  /** Unvested award shares of this symbol, and their value now. */
  awardShares: number;
  awardValue: number | null;
  /** This stock's share of what you own after buying (owned shares only). */
  afterShare: number | null;
  /** Everything, unvested awards included, after buying. */
  total: number;
  exposures: Exposure[];
  related: Related[];
  isFund: boolean;
}

export interface BuyCheckView {
  check: BuyCheck;
  amount: number;
  /** Whole and fractional shares the amount buys at the last close. */
  shares: number;
  fit: PortfolioFit;
  summary: Note[];
  fitSummary: Note[];
}

const YEAR = 252;

function correlation(a: number[], b: number[]): number | null {
  if (a.length < 40) return null;
  const ma = a.reduce((s, v) => s + v, 0) / a.length;
  const mb = b.reduce((s, v) => s + v, 0) / b.length;
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let k = 0; k < a.length; k++) {
    cov += (a[k]! - ma) * (b[k]! - mb);
    va += (a[k]! - ma) ** 2;
    vb += (b[k]! - mb) ** 2;
  }
  return va && vb ? cov / Math.sqrt(va * vb) : null;
}

/** Everything the "Thinking of buying?" page shows, or null when there are no prices yet. */
export async function loadBuyCheck(symbol: string, amount: number): Promise<BuyCheckView | null> {
  const [pf, awards] = await Promise.all([loadPortfolio(), loadAwards()]);
  const ownedSymbols = pf.rows.map((r) => r.holding.symbol);
  const awardSymbols = awards.grants.map((g) => g.grant.symbol);
  const adjusted = await loadAdjusted([symbol, "SPY", ...ownedSymbols, ...awardSymbols]);
  const series = adjusted.get(symbol);
  if (!series) return null;
  const check = buyCheck(series, symbol === "SPY" ? undefined : adjusted.get("SPY"));
  if (!check) return null;
  const price = check.situation.close;

  // --- What you own, with unvested awards and this purchase --------------------
  const byCompany = new Map<string, { owned: number; unvested: number }>();
  const add = (s: string, k: "owned" | "unvested", v: number) => {
    const e = byCompany.get(s) ?? { owned: 0, unvested: 0 };
    e[k] += v;
    byCompany.set(s, e);
  };
  for (const r of pf.rows) if (r.value != null) add(r.holding.symbol, "owned", r.value);
  for (const g of awards.grants)
    if (g.summary.unvestedValue != null) add(g.grant.symbol, "unvested", g.summary.unvestedValue);
  const total = [...byCompany.values()].reduce((s, e) => s + e.owned + e.unvested, 0) + amount;
  const exposures: Exposure[] = [
    ...byCompany.entries(),
    ...(byCompany.has(symbol) ? [] : [[symbol, { owned: 0, unvested: 0 }] as const]),
  ]
    .map(([s, e]) => {
      const buying = s === symbol ? amount : 0;
      return {
        symbol: s,
        owned: e.owned,
        unvested: e.unvested,
        buying,
        share: total > 0 ? (e.owned + e.unvested + buying) / total : 0,
      };
    })
    .sort((a, b) => b.share - a.share)
    .slice(0, 6);
  const pos = positionOf(pf, symbol);
  const mine = awards.grants.filter((g) => g.grant.symbol === symbol);
  const awardShares = mine.reduce((s, g) => s + g.summary.unvested, 0);
  const awardValue = mine.length
    ? mine.reduce((s, g) => s + (g.summary.unvestedValue ?? 0), 0)
    : null;
  const invested = pf.totals.value;

  // --- How it moved with the biggest things you own (past year) ----------------
  const candidates = new Map<string, Related["why"]>();
  for (const r of pf.rows.slice(0, 6))
    if (r.holding.symbol !== symbol) candidates.set(r.holding.symbol, "own");
  for (const s of awardSymbols)
    if (s !== symbol) candidates.set(s, candidates.has(s) ? "both" : "award");
  const recent = series.dates.slice(-YEAR - 1);
  const mineByDate = new Map(series.dates.map((d, i) => [d, series.adj.c[i]!]));
  const related: Related[] = [];
  for (const [s, why] of candidates) {
    const other = adjusted.get(s);
    if (!other) continue;
    const oByDate = new Map(other.dates.map((d, i) => [d, other.adj.c[i]!]));
    const a: number[] = [];
    const b: number[] = [];
    for (let k = 1; k < recent.length; k++) {
      const d0 = recent[k - 1]!;
      const d1 = recent[k]!;
      const x0 = mineByDate.get(d0);
      const x1 = mineByDate.get(d1);
      const y0 = oByDate.get(d0);
      const y1 = oByDate.get(d1);
      if (x0 && x1 && y0 && y1) {
        a.push(x1 / x0 - 1);
        b.push(y1 / y0 - 1);
      }
    }
    const c = correlation(a, b);
    if (c != null) related.push({ symbol: s, correlation: c, why });
  }
  related.sort((x, y) => y.correlation - x.correlation);

  const fit: PortfolioFit = {
    hasHoldings: pf.rows.length > 0,
    hasAwards: awards.grants.length > 0,
    invested,
    cash: pf.totals.cash,
    existing: pos ? { shares: pos.shares, value: pos.value } : null,
    awardShares,
    awardValue,
    afterShare: invested + amount > 0 ? ((pos?.value ?? 0) + amount) / (invested + amount) : null,
    total,
    exposures,
    related,
    isFund: symbol in ETF_NAMES,
  };
  return {
    check,
    amount,
    shares: price > 0 ? amount / price : 0,
    fit,
    summary: summaryNotes(check),
    fitSummary: fitNotes(symbol, fit),
  };
}
