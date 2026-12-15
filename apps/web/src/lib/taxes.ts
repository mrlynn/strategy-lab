import "server-only";
import {
  getTaxProfile,
  listRsuGrants,
  listTaxBuys,
  listTaxSales,
  loadBars,
} from "@strategy-lab/db";
import {
  buildSaleLots,
  estimateInvestmentTax,
  findWashSales,
  isTaxSheltered,
  rulesFor,
  vestBuys,
  vestIncomeFor,
  washWatch,
  type RsuGrant,
  type SaleLot,
  type TaxBuy,
  type TaxEstimate,
  type TaxProfile,
  type TaxSale,
  type VestIncome,
  type WashWatch,
} from "@strategy-lab/shared";
import { getDb } from "./db";
import { latestPrices, loadPortfolio } from "./holdings";
import { nyDate } from "./ny";

export interface HarvestCandidate {
  symbol: string;
  account: string;
  shares: number;
  loss: number;
}

export interface TaxView {
  year: number;
  today: string;
  /** Years with any sale or vest, plus this year and next, newest first. */
  years: number[];
  profile: TaxProfile;
  /** Sales in `year` in taxable accounts, as lots with their gains. */
  lots: SaleLot[];
  /** Sales in `year` inside retirement accounts: not taxed. */
  shelteredLots: SaleLot[];
  sales: TaxSale[];
  buys: TaxBuy[];
  vests: VestIncome[];
  vestIncome: number;
  /** Vests in the year the lab couldn't price. */
  unpricedVests: number;
  estimate: TaxEstimate;
  watch: WashWatch[];
  harvest: HarvestCandidate[];
  sources: string[];
}

/** Close on `date`, or the last close before it (vests on weekends use Friday's). */
function priceLookup(bars: Record<string, { date: string; c: number }[]>) {
  return (symbol: string, date: string): number | null => {
    const list = bars[symbol] ?? [];
    let lo = 0,
      hi = list.length - 1,
      found: number | null = null;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid]!.date <= date) {
        found = list[mid]!.c;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    // Don't reach back more than a week: older than that isn't the vest-day price.
    if (found != null) {
      const idx = lo - 1;
      const d = list[idx]!.date;
      if (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`) > 7 * 86_400_000)
        return null;
    }
    return found;
  };
}

async function vestPrices(grants: RsuGrant[], today: string) {
  const symbols = [...new Set(grants.map((g) => g.symbol))];
  const first = grants.flatMap((g) => g.vests.map((v) => v.date)).sort()[0];
  const bars =
    symbols.length && first && first <= today
      ? await loadBars(
          getDb(),
          symbols,
          {
            from: new Date(Date.parse(`${first}T00:00:00Z`) - 10 * 86_400_000)
              .toISOString()
              .slice(0, 10),
            to: today,
          },
          new Date(),
        )
      : {};
  return priceLookup(bars);
}

/** Everything the Taxes page needs for one tax year. */
export async function loadTaxes(year: number): Promise<TaxView> {
  const db = getDb();
  const today = nyDate();
  const [profile, sales, typedBuys, grants, portfolio] = await Promise.all([
    getTaxProfile(db),
    listTaxSales(db),
    listTaxBuys(db),
    listRsuGrants(db),
    loadPortfolio(),
  ]);
  const priceOn = await vestPrices(grants, today);
  const latest = await latestPrices(grants.map((g) => g.symbol));
  const buys = [...typedBuys, ...vestBuys(grants, today, priceOn)];

  const { lots: allLots, used } = buildSaleLots(sales, buys);
  const checked = findWashSales(allLots, buys, used);
  const inYear = checked.filter((l) => l.sold.startsWith(`${year}-`));
  const lots = inYear.filter((l) => !isTaxSheltered(l.account));
  const shelteredLots = inYear.filter((l) => isTaxSheltered(l.account));

  const vests = vestIncomeFor(grants, year, today, priceOn, (s) => latest.get(s)?.close ?? null);
  const vestIncome = vests.reduce((s, v) => s + (v.income ?? 0), 0);
  const estimate = estimateInvestmentTax(year, profile, lots, vestIncome);

  const harvest: HarvestCandidate[] = portfolio.rows
    .filter((r) => r.gain != null && r.gain < 0 && !isTaxSheltered(r.holding.account))
    .map((r) => ({
      symbol: r.holding.symbol,
      account: r.holding.account,
      shares: r.holding.shares,
      loss: -r.gain!,
    }))
    .sort((a, b) => b.loss - a.loss);
  const upcoming = grants.flatMap((g) =>
    g.vests.filter((v) => v.date > today).map((v) => ({ symbol: g.symbol, ...v })),
  );
  const watch = washWatch([...new Set(harvest.map((h) => h.symbol))], buys, upcoming, today);

  const thisYear = Number(today.slice(0, 4));
  const years = [
    ...new Set([
      thisYear + 1,
      thisYear,
      ...sales.map((s) => Number(s.sold.slice(0, 4))),
      ...grants
        .flatMap((g) => g.vests.map((v) => Number(v.date.slice(0, 4))))
        .filter((y) => y <= thisYear + 1),
    ]),
  ].sort((a, b) => b - a);

  return {
    year,
    today,
    years,
    profile,
    lots,
    shelteredLots,
    sales,
    buys,
    vests,
    vestIncome,
    unpricedVests: vests.filter((v) => v.income == null).length,
    estimate,
    watch,
    harvest,
    sources: rulesFor(year).rules.sources,
  };
}
