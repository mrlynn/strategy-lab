import { describe, expect, it } from "vitest";
import {
  buildSaleLots,
  DEFAULT_TAX_PROFILE,
  estimateInvestmentTax,
  federalTax,
  findWashSales,
  form8949Csv,
  longTermFrom,
  netGains,
  normalizeTaxProfile,
  parseTaxFile,
  termOf,
  vestBuys,
  vestIncomeFor,
  washWatch,
  type TaxBuy,
  type TaxSale,
} from "./tax";
import { rulesFor, TAX_YEARS } from "./tax-rules";

const sale = (p: Partial<TaxSale>): TaxSale => ({
  id: "s1",
  symbol: "AAA",
  account: "Brokerage",
  shares: 10,
  acquired: null,
  sold: "2026-06-01",
  proceeds: 1000,
  cost: null,
  washDisallowed: 0,
  termHint: null,
  source: "import",
  ...p,
});
const buy = (p: Partial<TaxBuy>): TaxBuy => ({
  id: "b1",
  symbol: "AAA",
  account: "Brokerage",
  date: "2025-01-02",
  shares: 10,
  price: 50,
  source: "import",
  ...p,
});

describe("termOf", () => {
  it("needs more than one year for long term", () => {
    expect(termOf("2025-03-10", "2026-03-10")).toBe("short");
    expect(termOf("2025-03-10", "2026-03-11")).toBe("long");
    expect(longTermFrom("2025-03-10")).toBe("2026-03-11");
  });
});

describe("parseTaxFile", () => {
  it("reads an E*TRADE stock plan gains and losses file, skipping summary rows", () => {
    const csv = [
      "Record Type,Symbol,Plan Type,Quantity,Date Acquired,Acquisition Cost,Adjusted Basis,Date Sold,Total Proceeds,Gain/Loss,Capital Gains Status,Wash Sale Disallowed Loss",
      "Summary,,,,,,,,10000,2000,,",
      "Sell,SPCX,RS,40,05/15/2027,0,4000,08/20/2027,4400,400,Short Term,",
      "Sell,SPCX,RS,10,05/15/2027,0,1000,09/01/2027,900,-100,Short Term,25",
    ].join("\n");
    const p = parseTaxFile(csv);
    expect(p.kind).toBe("sales");
    expect(p.broker).toBe("E*TRADE");
    expect(p.sales).toHaveLength(2);
    // Adjusted basis wins over the $0 acquisition cost.
    expect(p.sales[0]).toMatchObject({
      symbol: "SPCX",
      shares: 40,
      acquired: "2027-05-15",
      sold: "2027-08-20",
      proceeds: 4400,
      cost: 4000,
      termHint: "short",
    });
    expect(p.sales[1]!.washDisallowed).toBe(25);
  });

  it("reads a trade history, turning buys and sells into records", () => {
    const csv = [
      "TransactionDate,TransactionType,SecurityType,Symbol,Quantity,Amount,Price,Commission,Description",
      "01/05/26,Bought,EQ,MSFT,10,-4000,400,0,MICROSOFT",
      "02/01/26,Dividend,EQ,MSFT,0,8,0,0,DIV",
      "03/02/26,Sold,EQ,MSFT,-4,1700,425,0,MICROSOFT",
      "03/03/26,Bought,OPTN,MSFT 03/20/26 Call,1,-100,1,0,CALL",
    ].join("\n");
    const p = parseTaxFile(csv);
    expect(p.kind).toBe("trades");
    expect(p.buys).toEqual([
      { symbol: "MSFT", account: "Imported", date: "2026-01-05", shares: 10, price: 400 },
    ]);
    expect(p.sales[0]).toMatchObject({
      symbol: "MSFT",
      shares: 4,
      sold: "2026-03-02",
      proceeds: 1700,
      cost: null,
    });
    expect(p.skipped).toHaveLength(1);
  });

  it("explains a file it can't read", () => {
    expect(parseTaxFile("a,b\n1,2").error).toMatch(/columns/);
  });
});

describe("buildSaleLots", () => {
  it("matches unknown-cost sales to the earliest buys, splitting across lots", () => {
    const buys = [
      buy({ id: "b1", date: "2025-01-02", shares: 5, price: 50 }),
      buy({ id: "b2", date: "2026-03-01", shares: 10, price: 80 }),
    ];
    const { lots, used } = buildSaleLots(
      [sale({ shares: 8, proceeds: 800, sold: "2026-06-01" })],
      buys,
    );
    expect(lots).toHaveLength(2);
    expect(lots[0]).toMatchObject({
      shares: 5,
      acquired: "2025-01-02",
      cost: 250,
      term: "long",
      basisFrom: "matched",
    });
    expect(lots[0]!.proceeds).toBeCloseTo(500);
    expect(lots[1]).toMatchObject({ shares: 3, acquired: "2026-03-01", cost: 240, term: "short" });
    expect(used.get("b2")).toBe(3);
  });

  it("keeps unmatched shares with a missing cost", () => {
    const { lots } = buildSaleLots([sale({})], []);
    expect(lots[0]).toMatchObject({
      basisFrom: "missing",
      termFrom: "assumed",
      term: "short",
      gain: 1000,
    });
  });
});

describe("findWashSales", () => {
  it("flags a loss sale with a buy within 30 days, counting a vest as a buy", () => {
    const s = sale({
      id: "s1",
      acquired: "2025-01-02",
      cost: 1500,
      proceeds: 1000,
      shares: 10,
      sold: "2026-06-01",
    });
    const buys = [
      buy({ id: "own", date: "2025-01-02" }),
      buy({ id: "v", date: "2026-06-15", shares: 4, source: "vest" }),
    ];
    const { lots, used } = buildSaleLots([s], buys);
    const [l] = findWashSales(lots, buys, used);
    expect(l!.washFound).toBeCloseTo(200); // 4 of 10 shares replaced: 40% of a $500 loss
    expect(l!.taxGain).toBeCloseTo(-300);
    expect(l!.washBuys[0]).toMatchObject({ source: "vest", shares: 4 });
  });

  it("leaves gains and far-away buys alone", () => {
    const gain = sale({ acquired: "2025-01-02", cost: 500 });
    const loss = sale({ id: "s2", acquired: "2025-01-02", cost: 1500, sold: "2026-06-01" });
    const buys = [buy({ id: "late", date: "2026-07-15" })];
    const { lots, used } = buildSaleLots([gain, loss], buys);
    expect(findWashSales(lots, buys, used).every((l) => l.washFound === 0)).toBe(true);
  });

  it("doesn't double count a loss the broker already reported", () => {
    const s = sale({ acquired: "2025-01-02", cost: 1500, washDisallowed: 500 });
    const buys = [buy({ id: "x", date: "2026-06-10" })];
    const { lots, used } = buildSaleLots([s], buys);
    const [l] = findWashSales(lots, buys, used);
    expect(l!.washFound).toBe(0);
    expect(l!.taxGain).toBe(0);
  });
});

describe("netGains", () => {
  it("nets short against long", () => {
    const n = netGains(
      [
        { term: "short", taxGain: -2000 },
        { term: "long", taxGain: 5000 },
      ],
      { short: 0, long: 0 },
      3000,
    );
    expect(n.taxedShort).toBe(0);
    expect(n.taxedLong).toBe(3000);
  });
  it("caps a net loss at $3,000 and carries the rest, short term first", () => {
    const n = netGains(
      [
        { term: "short", taxGain: -2000 },
        { term: "long", taxGain: -4000 },
      ],
      { short: 0, long: 0 },
      3000,
    );
    expect(n.lossDeduction).toBe(3000);
    expect(n.carryForward).toEqual({ short: 0, long: 3000 });
  });
  it("uses carried-in losses", () => {
    const n = netGains([{ term: "short", taxGain: 5000 }], { short: 1000, long: 0 }, 3000);
    expect(n.taxedShort).toBe(4000);
  });
});

describe("federalTax", () => {
  const r = TAX_YEARS[2026]!;
  it("matches the 2026 brackets for a single filer", () => {
    // $100,000 pay - $16,100 deduction = $83,900 taxable.
    const expected = 12_400 * 0.1 + (50_400 - 12_400) * 0.12 + (83_900 - 50_400) * 0.22;
    expect(federalTax(100_000, 0, "single", r)).toBeCloseTo(expected, 6);
  });
  it("taxes long-term gains at 0% under the threshold and 15% above", () => {
    // $40,000 pay: 23,900 taxable ordinary. $30,000 gain: 25,550 at 0%, 4,450 at 15%.
    const base = federalTax(40_000, 0, "single", r);
    expect(federalTax(40_000, 30_000, "single", r) - base).toBeCloseTo(4_450 * 0.15, 6);
  });
  it("borrows the nearest year's rules for an unknown year", () => {
    expect(rulesFor(2031)).toMatchObject({ borrowed: true, rules: { year: 2027 } });
    expect(rulesFor(2026).borrowed).toBe(false);
  });
});

describe("estimateInvestmentTax", () => {
  it("splits the extra tax between vests and sales, and flags under-withholding", () => {
    const profile = { ...DEFAULT_TAX_PROFILE, wages: 200_000 };
    const lots = buildSaleLots(
      [sale({ acquired: "2024-01-02", cost: 10_000, proceeds: 20_000, sold: "2026-05-01" })],
      [],
    ).lots;
    const e = estimateInvestmentTax(2026, profile, lots, 100_000);
    expect(e.netting.taxedLong).toBe(10_000);
    // $300k income single: vests sit in the 32-35% brackets, so 22% withholding falls short.
    expect(e.vestGap).toBeGreaterThan(0);
    expect(e.fedFromSales).toBeCloseTo(1500, 0);
    // MAGI $310k > $200k: NIIT on the whole $10k gain.
    expect(e.niit).toBeCloseTo(380, 6);
    expect(e.stateFromSales).toBeCloseTo(307, 6);
  });
  it("asks for pay when it isn't known", () => {
    expect(estimateInvestmentTax(2026, DEFAULT_TAX_PROFILE, [], 0).needsWages).toBe(true);
  });
  it("normalises a stored profile", () => {
    expect(normalizeTaxProfile({ filingStatus: "x", stateRate: 5 })).toMatchObject({
      filingStatus: "single",
      stateRate: 0.2,
    });
  });
});

describe("stock awards", () => {
  const grants = [
    {
      id: "g",
      symbol: "SPCX",
      manualPrice: null,
      vests: [
        { date: "2026-05-15", shares: 100 },
        { date: "2026-11-15", shares: 50 },
        { date: "2027-02-15", shares: 50 },
      ],
    },
  ];
  it("prices past vests at that day's close and future ones at today's price", () => {
    const rows = vestIncomeFor(
      grants,
      2026,
      "2026-08-01",
      () => 20,
      () => 30,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      status: "vested",
      price: 20,
      income: 2000,
      priceFrom: "close",
    });
    expect(rows[1]).toMatchObject({ status: "upcoming", price: 30, priceFrom: "today" });
  });
  it("turns past vests into buys", () => {
    expect(vestBuys(grants, "2026-08-01", () => 20)).toHaveLength(1);
  });
  it("warns before a vest lands on a stock held at a loss", () => {
    const w = washWatch(
      ["SPCX"],
      [],
      [{ symbol: "SPCX", date: "2026-11-15", shares: 50 }],
      "2026-10-20",
    );
    expect(w[0]).toMatchObject({
      reason: "upcoming-vest",
      from: "2026-10-16",
      until: "2026-12-15",
    });
  });
});

describe("form8949Csv", () => {
  it("writes short-term rows first with W adjustments", () => {
    const s = sale({ acquired: "2025-09-02", cost: 1500, proceeds: 1000, washDisallowed: 100 });
    const l2 = sale({
      id: "s2",
      acquired: "2020-01-02",
      cost: 100,
      proceeds: 300,
      sold: "2026-01-05",
    });
    const { lots } = buildSaleLots([l2, s], []);
    const csv = form8949Csv(lots).trim().split("\n");
    expect(csv[0]).toMatch(/^Part,Description of property/);
    expect(csv[1]).toContain("I (short term),10 sh AAA,09/02/2025,06/01/2026,1000,1500,W,100,-400");
    expect(csv[2]).toMatch(/^II \(long term\)/);
  });
});

describe("isTaxSheltered", () => {
  it("spots retirement accounts by name", async () => {
    const { isTaxSheltered } = await import("./tax");
    expect(isTaxSheltered("Rollover IRA -1234")).toBe(true);
    expect(isTaxSheltered("Roth IRA")).toBe(true);
    expect(isTaxSheltered("401(k)")).toBe(true);
    expect(isTaxSheltered("Individual Brokerage -1111")).toBe(false);
    expect(isTaxSheltered("Stock plan (RSUs)")).toBe(false);
  });
});
