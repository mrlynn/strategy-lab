/**
 * The US federal figures the investment-tax estimate needs, one entry per tax
 * year, copied from the IRS's yearly inflation announcement. Nothing here is
 * remembered or guessed: each year names where its numbers came from, and a
 * year that isn't listed borrows the nearest one with a warning.
 *
 * Thresholds are taxable income (after the standard deduction). Each bracket
 * list is the income where that rate *starts*, lowest first.
 */

export type FilingStatus = "single" | "married" | "marriedSeparate" | "headOfHousehold";

export const FILING_STATUS_LABELS: Record<FilingStatus, string> = {
  single: "Single",
  married: "Married filing jointly",
  marriedSeparate: "Married filing separately",
  headOfHousehold: "Head of household",
};

export interface Bracket {
  /** Taxable income where this rate starts. */
  from: number;
  rate: number;
}

export interface TaxYearRules {
  year: number;
  standardDeduction: Record<FilingStatus, number>;
  ordinary: Record<FilingStatus, Bracket[]>;
  /** Long-term gains: taxable income where 15% starts and where 20% starts. */
  longTerm: Record<FilingStatus, { fifteen: number; twenty: number }>;
  /** Net investment income tax: 3.8% above these (not inflation adjusted). */
  niitThreshold: Record<FilingStatus, number>;
  niitRate: number;
  /** Most net capital loss that can come off other income in one year. */
  lossLimit: Record<FilingStatus, number>;
  /** Flat federal withholding employers usually use on bonuses and stock vests. */
  supplementalWithholding: { rate: number; overMillionRate: number };
  sources: string[];
}

const brackets = (starts: number[]): Bracket[] => {
  const rates = [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];
  return rates.map((rate, i) => ({ from: i === 0 ? 0 : starts[i - 1]!, rate }));
};

const NIIT = {
  single: 200_000,
  married: 250_000,
  marriedSeparate: 125_000,
  headOfHousehold: 200_000,
};
const LOSS = { single: 3_000, married: 3_000, marriedSeparate: 1_500, headOfHousehold: 3_000 };
const SUPPLEMENTAL = { rate: 0.22, overMillionRate: 0.37 };

export const TAX_YEARS: Record<number, TaxYearRules> = {
  2026: {
    year: 2026,
    standardDeduction: {
      single: 16_100,
      married: 32_200,
      marriedSeparate: 16_100,
      headOfHousehold: 24_150,
    },
    ordinary: {
      single: brackets([12_400, 50_400, 105_700, 201_775, 256_225, 640_600]),
      married: brackets([24_800, 100_800, 211_400, 403_550, 512_450, 768_700]),
      marriedSeparate: brackets([12_400, 50_400, 105_700, 201_775, 256_225, 384_350]),
      headOfHousehold: brackets([17_700, 67_450, 105_700, 201_750, 256_200, 640_600]),
    },
    longTerm: {
      single: { fifteen: 49_450, twenty: 545_500 },
      married: { fifteen: 98_900, twenty: 613_700 },
      marriedSeparate: { fifteen: 49_450, twenty: 306_850 },
      headOfHousehold: { fifteen: 66_200, twenty: 579_600 },
    },
    niitThreshold: NIIT,
    niitRate: 0.038,
    lossLimit: LOSS,
    supplementalWithholding: SUPPLEMENTAL,
    sources: [
      "IRS Rev. Proc. 2025-32 (tax year 2026 inflation adjustments): https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill",
      "Long-term gains thresholds and head-of-household brackets as tabled from Rev. Proc. 2025-32 by the Tax Foundation: https://taxfoundation.org/data/all/federal/2026-tax-brackets/",
      "Net investment income tax (IRC 1411), capital loss limit (IRC 1211(b)), 22%/37% supplemental withholding (Treas. Reg. 31.3402(g)-1): fixed in law, not inflation adjusted.",
    ],
  },
  2027: {
    year: 2027,
    standardDeduction: {
      single: 16_600,
      married: 33_200,
      marriedSeparate: 16_600,
      headOfHousehold: 24_925,
    },
    ordinary: {
      single: brackets([12_800, 52_025, 109_125, 208_325, 264_550, 661_375]),
      married: brackets([25_600, 104_050, 218_250, 416_650, 529_100, 793_650]),
      marriedSeparate: brackets([12_800, 52_025, 109_125, 208_325, 264_550, 396_825]),
      headOfHousehold: brackets([18_250, 69_650, 109_100, 208_300, 264_550, 661_350]),
    },
    longTerm: {
      single: { fifteen: 51_050, twenty: 563_200 },
      married: { fifteen: 102_100, twenty: 633_600 },
      marriedSeparate: { fifteen: 51_050, twenty: 316_800 },
      headOfHousehold: { fifteen: 68_350, twenty: 598_400 },
    },
    niitThreshold: NIIT,
    niitRate: 0.038,
    lossLimit: LOSS,
    supplementalWithholding: SUPPLEMENTAL,
    sources: [
      "IRS tax year 2027 inflation adjustments: https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2027-taxpayers-continue-to-benefit-from-the-working-families-tax-cuts",
      "2027 long-term gains thresholds: https://www.kiplinger.com/taxes/irs-updates-capital-gains-tax-thresholds-for-2027",
      "2027 head-of-household brackets: https://www.nerdwallet.com/taxes/news/tax-changes-2027",
      "Married-filing-separately brackets are half of joint, except the 37% start (half of joint's), per IRC 1(d).",
      "Net investment income tax (IRC 1411), capital loss limit (IRC 1211(b)), 22%/37% supplemental withholding (Treas. Reg. 31.3402(g)-1): fixed in law, not inflation adjusted.",
    ],
  },
};

/** Pennsylvania's flat personal income tax rate (61 Pa. Code; 3.07% since 2004). */
export const PA_RATE = 0.0307;

/** The rules for `year`, or the nearest year the lab has, with a note saying so. */
export function rulesFor(year: number): { rules: TaxYearRules; borrowed: boolean } {
  const exact = TAX_YEARS[year];
  if (exact) return { rules: exact, borrowed: false };
  const years = Object.keys(TAX_YEARS)
    .map(Number)
    .sort((a, b) => Math.abs(a - year) - Math.abs(b - year) || b - a);
  return { rules: TAX_YEARS[years[0]!]!, borrowed: true };
}
