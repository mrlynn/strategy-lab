import { FILING_STATUS_LABELS, form8949Csv, type SaleLot } from "@strategy-lab/shared";
import type { TaxView } from "./taxes";

const usd = (n: number) =>
  `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pctText = (n: number) => `${(n * 100).toFixed(2).replace(/\.?0+$/, "")}%`;

export const NOT_ADVICE =
  "Estimates from Strategy Lab to plan with and to hand to a tax preparer. Not tax advice and not a tax return. Your broker's Form 1099-B and your W-2 are the official numbers; where they differ, they win.";

/** Form 8949-style rows for one year, for tax software or a preparer. */
export function exportCsv(v: TaxView): string {
  return form8949Csv(v.lots, v.profile.countFoundWashSales);
}

/** A one-page Markdown summary to send a preparer. */
export function exportMarkdown(v: TaxView): string {
  const e = v.estimate;
  const n = e.netting;
  const L: string[] = [];
  L.push(`# Investment tax summary, ${v.year}`, "");
  L.push(`_${NOT_ADVICE}_`, "");
  L.push(
    `Prepared ${v.today}. Filing status assumed: ${FILING_STATUS_LABELS[v.profile.filingStatus]}.`,
    "",
  );
  L.push("## Sales (capital gains and losses)", "");
  L.push("| | Gains | Losses | Net |", "|---|---:|---:|---:|");
  L.push(
    `| Short term (held 1 year or less) | ${usd(n.shortGains)} | ${usd(-n.shortLosses)} | ${usd(n.shortGains - n.shortLosses)} |`,
  );
  L.push(
    `| Long term (held more than 1 year) | ${usd(n.longGains)} | ${usd(-n.longLosses)} | ${usd(n.longGains - n.longLosses)} |`,
  );
  L.push("");
  if (v.profile.carryover.short || v.profile.carryover.long)
    L.push(
      `Losses carried in from earlier years: short term ${usd(v.profile.carryover.short)}, long term ${usd(v.profile.carryover.long)}.`,
      "",
    );
  if (n.lossDeduction > 0)
    L.push(
      `Net loss: ${usd(n.lossDeduction)} comes off other income this year; carry forward ${usd(n.carryForward.short)} short term and ${usd(n.carryForward.long)} long term.`,
      "",
    );
  L.push(`${v.lots.length} lot(s) in the attached Form 8949-style CSV.`, "");
  const flags = flagLines(v.lots, v.profile.countFoundWashSales);
  if (flags.length) L.push("### Please check", "", ...flags.map((f) => `- ${f}`), "");
  if (v.shelteredLots.length)
    L.push(
      `${v.shelteredLots.length} sale(s) inside retirement accounts (${[...new Set(v.shelteredLots.map((l) => l.account))].join(", ")}) are left out: not taxed when sold.`,
      "",
    );

  L.push("## Stock awards (RSUs) vesting", "");
  if (!v.vests.length) L.push("No vests this year.", "");
  else {
    L.push(
      "| Vest date | Ticker | Shares | Price per share | Counted as pay (and cost basis) | |",
      "|---|---|---:|---:|---:|---|",
    );
    for (const r of v.vests)
      L.push(
        `| ${r.date} | ${r.symbol} | ${r.shares} | ${r.price != null ? usd(r.price) : "?"} | ${r.income != null ? usd(r.income) : "?"} | ${r.status === "upcoming" ? "not yet vested, today's price" : r.priceFrom === "close" ? "closing price that day" : "estimated price"} |`,
      );
    L.push("");
    L.push(
      `Vest pay is already on the W-2 from the employer. The cost basis of vested shares is the vest-day value above; brokers often report RSU basis as $0 or leave it blank on the 1099-B, which would tax that pay twice if not corrected (Form 8949 code B).`,
      "",
    );
  }

  L.push("## Rough federal and state estimate", "");
  if (e.needsWages)
    L.push(
      "Yearly pay wasn't entered, so the brackets are a guess from investment income alone.",
      "",
    );
  else
    L.push(
      `Yearly pay assumed (not counting stock awards): ${usd(v.profile.wages!)}. Standard deduction.`,
      "",
    );
  L.push("| | Amount |", "|---|---:|");
  L.push(`| Extra federal income tax from vests | ${usd(e.fedFromVests)} |`);
  L.push(`| Usually withheld on vests (22% federal) | ${usd(e.withheldOnVests)} |`);
  L.push(`| Extra federal income tax from sales | ${usd(e.fedFromSales)} |`);
  L.push(`| Net investment income tax (3.8%) | ${usd(e.niit)} |`);
  L.push(
    `| ${v.profile.stateName} tax on sales (${pctText(v.profile.stateRate)}) | ${usd(e.stateFromSales)} |`,
  );
  L.push(
    `| ${v.profile.stateName} tax on vests (${pctText(v.profile.stateRate)}, usually withheld) | ${usd(e.stateFromVests)} |`,
  );
  L.push("");
  if (e.borrowedRules)
    L.push(
      `Tax-year ${v.year} figures aren't published yet; ${e.rulesYear} figures were used.`,
      "",
    );
  L.push("Ignores dividends, interest, credits, itemized deductions, AMT and local taxes.", "");
  L.push("### Where the figures come from", "", ...v.sources.map((s) => `- ${s}`), "");
  return L.join("\n");
}

function flagLines(lots: readonly SaleLot[], countFound: boolean): string[] {
  const out: string[] = [];
  const missing = lots.filter((l) => l.basisFrom === "missing");
  if (missing.length)
    out.push(
      `${missing.length} lot(s) have no price paid (${[...new Set(missing.map((l) => l.symbol))].join(", ")}); counted as $0 cost.`,
    );
  const assumed = lots.filter((l) => l.termFrom === "assumed");
  if (assumed.length)
    out.push(`${assumed.length} lot(s) have no date bought; treated as short term.`);
  const matched = lots.filter((l) => l.basisFrom === "matched");
  if (matched.length)
    out.push(
      `${matched.length} lot(s) had their price paid matched to the earliest buys (first in, first out). Compare with the 1099-B.`,
    );
  const found = lots.filter((l) => l.washFound > 0);
  if (found.length)
    out.push(
      `${found.length} possible wash sale(s) the broker didn't report (a buy or vest of the same stock within 30 days, possibly in another account): ${usd(found.reduce((s, l) => s + l.washFound, 0))} of loss${countFound ? " disallowed in this estimate" : " NOT disallowed in this estimate"}.`,
    );
  return out;
}

/** Machine-readable copy for other tools (such as a tax-prep app). */
export function exportJson(v: TaxView) {
  return {
    format: "strategy-lab.investment-taxes/v1",
    note: NOT_ADVICE,
    year: v.year,
    preparedOn: v.today,
    profile: v.profile,
    lots: v.lots.map((l) => ({
      symbol: l.symbol,
      account: l.account,
      shares: l.shares,
      acquired: l.acquired,
      sold: l.sold,
      proceeds: l.proceeds,
      cost: l.cost,
      term: l.term,
      washSaleAdjustment: l.washReported + (v.profile.countFoundWashSales ? l.washFound : 0),
      gain: l.taxGain - (v.profile.countFoundWashSales ? 0 : l.washFound),
      basisFrom: l.basisFrom,
      termFrom: l.termFrom,
    })),
    vests: v.vests,
    netting: v.estimate.netting,
    estimate: v.estimate,
    sources: v.sources,
  };
}
