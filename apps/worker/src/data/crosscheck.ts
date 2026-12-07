import { adjustBars, type CorporateAction, type RawBar } from "@strategy-lab/engine";

export interface SeriesDiff {
  symbol: string;
  against: string;
  comparedDays: number;
  /** Largest gap after lining both series up on the last common day. */
  maxDiffPct: number;
  maxDiffDate?: string;
  /** Days where the two disagree by more than the tolerance. */
  badDays: { date: string; ours: number; theirs: number; diffPct: number }[];
}

/**
 * Compares our adjusted closes (raw bars + stored splits/dividends) with
 * another source's adjusted closes. Both are scaled to agree on the last
 * common day, so only the shape of the history is compared. A growing gap
 * further back usually means a missing or wrong dividend or split.
 */
export function compareAdjusted(
  symbol: string,
  ours: { bars: readonly RawBar[]; actions: readonly CorporateAction[] },
  theirs: readonly { date: string; adjClose: number }[],
  against: string,
  tolerancePct = 0.5,
): SeriesDiff {
  const s = adjustBars(symbol, ours.bars, ours.actions);
  const mine = new Map(s.dates.map((d, i) => [d, s.adj.c[i]!]));
  const common = theirs.filter((t) => mine.has(t.date) && t.adjClose > 0);
  const out: SeriesDiff = {
    symbol,
    against,
    comparedDays: common.length,
    maxDiffPct: 0,
    badDays: [],
  };
  if (!common.length) return out;
  const last = common.at(-1)!;
  const scale = last.adjClose / mine.get(last.date)!;
  for (const t of common) {
    const o = mine.get(t.date)! * scale;
    const diffPct = (o / t.adjClose - 1) * 100;
    if (Math.abs(diffPct) > Math.abs(out.maxDiffPct)) {
      out.maxDiffPct = diffPct;
      out.maxDiffDate = t.date;
    }
    if (Math.abs(diffPct) > tolerancePct)
      out.badDays.push({ date: t.date, ours: o, theirs: t.adjClose, diffPct });
  }
  return out;
}

/** Raw closes should match almost exactly between sources. */
export function compareRaw(
  symbol: string,
  ours: readonly RawBar[],
  theirs: readonly { date: string; close: number }[],
  tolerancePct = 0.2,
): {
  symbol: string;
  comparedDays: number;
  mismatches: { date: string; ours: number; theirs: number }[];
} {
  const mine = new Map(ours.map((b) => [b.date, b.c]));
  const mismatches: { date: string; ours: number; theirs: number }[] = [];
  let n = 0;
  for (const t of theirs) {
    const o = mine.get(t.date);
    if (o === undefined) continue;
    n++;
    if (Math.abs(o / t.close - 1) * 100 > tolerancePct)
      mismatches.push({ date: t.date, ours: o, theirs: t.close });
  }
  return { symbol, comparedDays: n, mismatches };
}
