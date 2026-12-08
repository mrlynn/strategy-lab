import "server-only";
import { listRsuGrants } from "@strategy-lab/db";
import { summarizeGrant, type GrantSummary, type RsuGrant } from "@strategy-lab/shared";
import { getDb } from "./db";
import { latestPrices } from "./holdings";
import { nyDate } from "./ny";

export interface GrantView {
  grant: RsuGrant;
  summary: GrantSummary;
}

export interface AwardsView {
  grants: GrantView[];
  today: string;
  /** Sums across grants that have a price. */
  totals: { unvested: number; unvestedValue: number | null; nextYearValue: number | null };
}

/** Every stock award (or one ticker's), with where it stands today. */
export async function loadAwards(symbol?: string): Promise<AwardsView> {
  const grants = await listRsuGrants(getDb(), symbol);
  const prices = await latestPrices(grants.map((g) => g.symbol));
  const today = nyDate();
  const views = grants.map((grant) => {
    const p = prices.get(grant.symbol);
    return {
      grant,
      summary: summarizeGrant(grant, today, p ? { close: p.close, date: p.date } : null),
    };
  });
  const priced = views.filter((v) => v.summary.price != null);
  return {
    grants: views,
    today,
    totals: {
      unvested: views.reduce((s, v) => s + v.summary.unvested, 0),
      unvestedValue: priced.length
        ? priced.reduce((s, v) => s + v.summary.unvestedValue!, 0)
        : null,
      nextYearValue: priced.length
        ? priced.reduce((s, v) => s + v.summary.nextYearValue!, 0)
        : null,
    },
  };
}
