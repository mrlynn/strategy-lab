import type { NewsItemDoc, NewsRollupDoc } from "@strategy-lab/db";
import {
  describeInsiderTrade,
  formLabel,
  newsReaction,
  SCORE_LABEL,
  type Confidence,
  type Horizon,
  type Leaning,
  type NewsImpact,
  type NewsKind,
  type NewsReaction,
  type NewsTopic,
  type RollupScore,
  type Strength,
} from "@strategy-lab/shared";

/** JSON-safe view of one news item for the page (client components get these). */
export interface NewsView {
  id: string;
  kind: NewsKind;
  symbols: string[];
  publishedAt: string;
  headline: string;
  url: string;
  outlet: string;
  teaser: string | null;
  /** The app's own reading of a filing. */
  plain: string | null;
  formLabel: string | null;
  /** One line per insider trade (Form 4). */
  insiderLines: string[];
  /** True when an insider bought on the open market. */
  insiderBuy: boolean;
  reaction: NewsReaction | null;
  ai: {
    summary: string;
    whyItMatters: string;
    topic: NewsTopic;
    aboutTheCompany: boolean;
    impact: NewsImpact | null;
    terms: { term: string; meaning: string }[];
    unsupportedNumbers: string[];
    model: string;
    analyzedAt: string;
  } | null;
  aiError: string | null;
}

export function toNewsView(
  item: NewsItemDoc,
  focus: string | null,
  series?: { dates: readonly string[]; closes: readonly number[] },
): NewsView {
  const impact =
    item.ai?.impacts.find((i) => i.symbol === focus) ??
    (focus ? null : (item.ai?.impacts[0] ?? null));
  const insider = item.filing?.insider ?? [];
  return {
    id: item._id,
    kind: item.kind,
    symbols: item.symbols,
    publishedAt: item.publishedAt.toISOString(),
    headline: item.headline,
    url: item.url,
    outlet: item.outlet ?? (item.source === "sec" ? "SEC EDGAR" : "News"),
    teaser: item.teaser ?? null,
    plain: item.plain ?? null,
    formLabel: item.filing ? formLabel(item.filing.form) : null,
    insiderLines: insider
      .filter((t) => t.code === "P" || t.code === "S")
      .concat(insider.filter((t) => t.code !== "P" && t.code !== "S"))
      .slice(0, 4)
      .map(describeInsiderTrade),
    insiderBuy: insider.some((t) => t.code === "P"),
    reaction: series ? newsReaction(item.publishedAt, series.dates, series.closes) : null,
    ai: item.ai
      ? {
          summary: item.ai.summary,
          whyItMatters: item.ai.whyItMatters,
          topic: item.ai.topic,
          aboutTheCompany: item.ai.aboutTheCompany,
          impact,
          terms: item.ai.terms,
          unsupportedNumbers: item.ai.unsupportedNumbers,
          model: item.ai.model,
          analyzedAt: item.ai.analyzedAt.toISOString(),
        }
      : null,
    aiError: item.aiError ?? null,
  };
}

export interface RollupView {
  symbol: string;
  score: RollupScore;
  scoreLabel: string;
  confidence: Confidence;
  headline: string;
  summary: string;
  bullCase: string[];
  bearCase: string[];
  watchFor: string[];
  politicians: string | null;
  itemIds: string[];
  itemCount: number;
  days: number;
  model: string;
  createdAt: string;
  unsupportedNumbers: string[];
}

export function toRollupView(r: NewsRollupDoc): RollupView {
  return {
    symbol: r.symbol,
    score: r.score,
    scoreLabel: SCORE_LABEL[r.score],
    confidence: r.confidence,
    headline: r.headline,
    summary: r.summary,
    bullCase: r.bullCase,
    bearCase: r.bearCase,
    watchFor: r.watchFor,
    politicians: r.politicians,
    itemIds: r.itemIds ?? [],
    itemCount: r.itemCount,
    days: r.days,
    model: r.model,
    createdAt: r.createdAt.toISOString(),
    unsupportedNumbers: r.unsupportedNumbers,
  };
}

export type CitationPart = { text: string } | { n: number; id: string | null };

/** Splits "Revenue grew [N1, N3]." into text and citation pieces. */
export function citationParts(text: string, itemIds: readonly string[]): CitationPart[] {
  const out: CitationPart[] = [];
  let last = 0;
  for (const m of text.matchAll(/\s?\[((?:N\d+(?:,\s*)?)+)\]/g)) {
    if (m.index! > last) out.push({ text: text.slice(last, m.index) });
    for (const n of m[1]!.matchAll(/N(\d+)/g)) {
      const k = Number(n[1]);
      out.push({ n: k, id: itemIds[k - 1] ?? null });
    }
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Colors for a leaning, as MUI palette names. */
export const LEANING_COLOR: Record<Leaning, "success" | "error" | "warning" | "default"> = {
  positive: "success",
  negative: "error",
  mixed: "warning",
  neutral: "default",
};

export const LEANING_SHORT: Record<Leaning, string> = {
  positive: "Leans good",
  negative: "Leans bad",
  mixed: "Mixed",
  neutral: "Neutral",
};

export const STRENGTH_LABEL: Record<Strength, string> = {
  small: "small",
  moderate: "moderate",
  large: "big",
};

export const HORIZON_SHORT: Record<Horizon, string> = {
  days: "Short term (days to weeks)",
  months: "Medium term (months)",
  years: "Long term (years)",
  unclear: "Timing unclear",
};

export const SCORE_COLOR: Record<RollupScore, "success" | "error" | "warning"> = {
  [-2]: "error",
  [-1]: "error",
  0: "warning",
  1: "success",
  2: "success",
};

/** A politician's trade with the news from the weeks before it. */
export interface TradeWithNews {
  tradeDate: string;
  disclosedDate: string;
  who: string;
  memberKey: string;
  type: "buy" | "sell";
  amountText: string;
  items: NewsView[];
}

/**
 * Groups news around each politician trade: what came out in the 45 days
 * before (and the week after) they traded. Newest trades first, max `limit`.
 */
export function newsAroundTrades(
  trades: readonly {
    tradeDate: string;
    disclosedDate: string;
    memberName: string;
    memberKey: string;
    type: string;
    amountText: string;
  }[],
  items: readonly NewsView[],
  limit = 5,
): TradeWithNews[] {
  const out: TradeWithNews[] = [];
  const seen = new Set<string>();
  for (const t of trades) {
    if (t.type !== "buy" && !t.type.includes("sell")) continue;
    const key = `${t.memberKey}|${t.tradeDate}|${t.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const at = Date.parse(`${t.tradeDate}T00:00:00Z`);
    const from = at - 45 * 86_400_000;
    const to = at + 8 * 86_400_000;
    out.push({
      tradeDate: t.tradeDate,
      disclosedDate: t.disclosedDate,
      who: t.memberName,
      memberKey: t.memberKey,
      type: t.type === "buy" ? "buy" : "sell",
      amountText: t.amountText,
      items: items
        .filter((i) => {
          const p = Date.parse(i.publishedAt);
          return p >= from && p < to;
        })
        .filter((i) => i.kind !== "insider" || i.insiderLines.length > 0)
        .slice(0, 6),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export { SCORE_LABEL };
