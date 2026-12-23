import { describe, expect, it } from "vitest";
import {
  withLivePrices,
  csvRows,
  maskAccount,
  parseAmount,
  parsePortfolioCsv,
  positionOf,
  valuePortfolio,
  type Holding,
} from "./holdings";

// Made-up numbers in E*TRADE's portfolio download layout. Not anyone's real account.
const etrade = `Account Summary
Account,Net Account Value,Total Gain $,Total Gain %,Day's Gain Unrealized $,Day's Gain Unrealized %,Available For Withdrawal,Cash Purchasing Power
Individual Brokerage -9876,"31,254.10","6,102.45",24.26,-120.33,-0.38,"1,500.00","1,500.00"

View Summary - All Positions
Symbol,Last Price $,Change $,Change %,Qty #,Price Paid $,Day's Gain $,Total Gain $,Total Gain %,Value $
AAPL,195.00,-1.10,-0.56,40,120.50,-44.00,"2,980.00",61.83,"7,800.00"
MSFT,410.25,2.05,0.50,12.5,300.00,25.63,"1,378.13",36.75,"5,128.13"
VTI,250.10,0.40,0.16,30,"210.00",12.00,"1,203.00",19.10,"7,503.00"
AAPL,195.00,-1.10,-0.56,10,180.00,-11.00,150.00,8.33,"1,950.00"
AAPL Jan 15 '27 $250 Call,1.20,0.05,4.35,2,3.00,10.00,-360.00,-60.00,240.00
BRK B,455.00,1.00,0.22,4,350.00,4.00,420.00,30.00,"1,820.00"
CASH,,,,,,,,,"1,500.00"
TOTAL,,,,,,-120.33,"6,102.45",24.26,"31,254.10"

Generated at Dec 07 2026 08:15 PM ET
`;

describe("csvRows and parseAmount", () => {
  it("handles quotes, commas and CRLF", () => {
    expect(csvRows('a,"b, c","d ""e"""\r\n1,2,3')).toEqual([
      ["a", "b, c", 'd "e"'],
      ["1", "2", "3"],
    ]);
  });
  it("reads money the way brokers write it", () => {
    expect(parseAmount("$1,234.50")).toBe(1234.5);
    expect(parseAmount("(12.30)")).toBe(-12.3);
    expect(parseAmount("--")).toBeNull();
    expect(parseAmount("+4.5%")).toBe(4.5);
    expect(parseAmount("abc")).toBeNull();
  });
  it("masks long account numbers", () => {
    expect(maskAccount("Brokerage 123456789")).toBe("Brokerage …6789");
    expect(maskAccount("Individual Brokerage -9876")).toBe("Individual Brokerage -9876");
  });
});

describe("parsePortfolioCsv: E*TRADE layout", () => {
  const p = parsePortfolioCsv(etrade);
  it("finds the account, its cash and the file date", () => {
    expect(p.broker).toBe("E*TRADE");
    expect(p.error).toBeUndefined();
    expect(p.asOf).toBe("2026-12-07");
    expect(p.accounts.map((a) => a.name)).toEqual(["Individual Brokerage -9876"]);
    expect(p.accounts[0]!.cash).toBe(1500);
  });
  it("reads positions, adding up lots of the same ticker", () => {
    const pos = p.accounts[0]!.positions;
    expect(pos.map((x) => x.symbol)).toEqual(["AAPL", "MSFT", "VTI", "BRK.B"]);
    const aapl = pos[0]!;
    expect(aapl.shares).toBe(50);
    expect(aapl.costPerShare).toBeCloseTo((40 * 120.5 + 10 * 180) / 50, 6);
    expect(aapl.value).toBe(9750);
    expect(pos[1]!.shares).toBe(12.5);
    expect(pos[1]!.lastPrice).toBe(410.25);
  });
  it("skips options with a reason and ignores the TOTAL line", () => {
    expect(p.skipped).toHaveLength(1);
    expect(p.skipped[0]!.reason).toMatch(/Options/);
  });
});

describe("parsePortfolioCsv: other layouts", () => {
  it("accepts a plain spreadsheet with total cost", () => {
    const p = parsePortfolioCsv('Ticker,Shares,Cost Basis\nnvda,10,"$1,000"\nQQQ,2,\n');
    expect(p.broker).toBe("Spreadsheet");
    expect(p.accounts[0]!.name).toBe("Imported");
    expect(p.accounts[0]!.positions).toEqual([
      {
        account: "Imported",
        symbol: "NVDA",
        shares: 10,
        costPerShare: 100,
        lastPrice: null,
        value: null,
      },
      {
        account: "Imported",
        symbol: "QQQ",
        shares: 2,
        costPerShare: null,
        lastPrice: null,
        value: null,
      },
    ]);
  });
  it("names accounts from label lines when a file has several", () => {
    const p = parsePortfolioCsv(
      [
        "Rollover IRA -1111",
        "Symbol,Quantity,Price Paid",
        "SPY,5,400",
        "",
        "Individual Brokerage -2222",
        "Symbol,Quantity,Price Paid",
        "SPY,1,500",
        "MDB,-3,300",
      ].join("\n"),
    );
    expect(p.accounts.map((a) => [a.name, a.positions.length])).toEqual([
      ["Rollover IRA -1111", 1],
      ["Individual Brokerage -2222", 1],
    ]);
    expect(p.skipped[0]!.reason).toMatch(/Short/);
  });
  it("explains a file it can't read", () => {
    expect(parsePortfolioCsv("Date,Amount\n2026-01-01,5").error).toMatch(/positions table/);
  });
});

describe("valuePortfolio", () => {
  const h = (
    symbol: string,
    shares: number,
    cps: number | null,
    extra: Partial<Holding> = {},
  ): Holding => ({
    id: symbol,
    account: "A",
    symbol,
    shares,
    costPerShare: cps,
    source: "manual",
    updatedAt: "2026-12-07T00:00:00Z",
    ...extra,
  });
  it("values, gains, weights and today's change", () => {
    const prices = new Map([
      ["AAPL", { close: 200, date: "2026-12-07", dayChange: 0.01 }],
      ["VTI", { close: 250, date: "2026-12-07", dayChange: null }],
    ]);
    const pf = valuePortfolio(
      [
        h("AAPL", 10, 150),
        h("VTI", 4, null),
        h("XYZ", 3, 10, { filePrice: 20, fileAsOf: "2026-12-05" }),
        h("ZZZ", 1, 5),
      ],
      prices,
      100,
    );
    const by = new Map(pf.rows.map((r) => [r.holding.symbol, r]));
    expect(by.get("AAPL")!.value).toBe(2000);
    expect(by.get("AAPL")!.gain).toBe(500);
    expect(by.get("AAPL")!.dayGain).toBeCloseTo(2000 - 2000 / 1.01, 6);
    expect(by.get("XYZ")!.priceFrom).toBe("file");
    expect(by.get("ZZZ")!.value).toBeNull();
    expect(pf.totals.value).toBe(2000 + 1000 + 60);
    expect(pf.totals.gain).toBe(500 + 30);
    expect(pf.totals.gainPct).toBeCloseTo(530 / 1530, 6);
    expect(pf.totals.unpriced).toBe(1);
    expect(pf.totals.noCost).toBe(1);
    expect(by.get("AAPL")!.weight).toBeCloseTo(2000 / 3060, 6);
    expect(pf.rows[0]!.holding.symbol).toBe("AAPL");
  });
  it("adds one ticker across accounts", () => {
    const pf = valuePortfolio(
      [h("SPY", 2, 400), h("SPY", 1, 500, { id: "b", account: "B" })],
      new Map([["SPY", { close: 600, date: "d", dayChange: 0 }]]),
    );
    const pos = positionOf(pf, "SPY")!;
    expect(pos.shares).toBe(3);
    expect(pos.costPerShare).toBeCloseTo(1300 / 3, 6);
    expect(pos.gain).toBe(500);
    expect(pos.accounts).toEqual(["A", "B"]);
  });
});

describe("parsePortfolioCsv: E*TRADE stock plan (RSU) download", () => {
  // The real header row of the "Restricted Stock" tab; the rows below are made up.
  const header =
    "Record Type,Symbol,Grant Date,Settlement Type,Granted Qty.,Withheld Qty.,Vested Qty.,Unvested Qty.,Deferred / Pending Release Qty.,Sellable Qty.,Est. Market Value,Grant Number,Cancelled Qty.,Pending Sale Qty.,Blocked Qty.,Type,Class,Status,Vest Period,Vest Date,Deferred Until,Granted Qty.,Other Reason for cancelled qty,Cancelled Qty.,Date Cancelled,Vested Qty.,Released Qty,Released Amount,Sellable Qty.,Blocked Qty.,Blocked Share Qty.,Total Taxes Paid,Sellable Qty.,Pending Sale Qty.,Sellable Est. Market Value,Est. Cost Basis (per share):,Est. Taxable Gain/Loss (per share):,Tax Status,Shares Traded for taxes,Tax Status,Tax Description,Taxable Gain,Effective Tax Rate,Withholding Amount,Total Estimated Tax Withholding,Dividend,Dividend Record Date,Dividend Payable Date,Dividend Cancel Date,Dividend Release Date,Dividend Type,Dividend Per Share,Dividend Market Value,Dividend Cash,Dividend Share,Release Dividend Shares,Dividend Fractional Shares Remaining,Dividend Market Value at Release,Cash-in-Lieu,Blocked,Blocked Type,Release Date,Max Payout";
  const cols = header.split(",");
  const nth = (name: string, n = 0) => cols.flatMap((c, i) => (c === name ? [i] : []))[n]!;
  const row = (vals: [number, string][]) => {
    const r = cols.map(() => "");
    for (const [i, v] of vals) r[i] = v;
    return r.map((v) => (v.includes(",") ? `"${v}"` : v)).join(",");
  };
  const text = [
    header,
    row([
      [0, "Grant"],
      [1, "ACME"],
      [2, "03/15/2024"],
      [7, "60"],
      [9, "40"],
      [10, "$4,000.00"],
    ]),
    row([
      [0, "Vest Schedule"],
      [nth("Vest Date"), "03/15/2025"],
      [nth("Sellable Qty.", 2), "25"],
      [nth("Est. Cost Basis (per share):"), "$80.00"],
    ]),
    row([
      [0, "Vest Schedule"],
      [nth("Vest Date"), "03/15/2026"],
      [nth("Sellable Qty.", 2), "15"],
      [nth("Est. Cost Basis (per share):"), "$120.00"],
    ]),
    row([
      [0, "Tax Withholding"],
      [nth("Tax Description"), "Federal"],
      [nth("Withholding Amount"), "$500.00"],
    ]),
    row([
      [0, "Grant"],
      [1, "ACME"],
      [2, "03/15/2025"],
      [7, "100"],
      [9, "0"],
    ]),
    row([
      [0, "Totals"],
      [9, "40"],
    ]),
  ].join("\n");
  const p = parsePortfolioCsv(text);
  it("counts sellable shares, averages the vest-day cost, and notes unvested ones", () => {
    expect(p.error).toBeUndefined();
    expect(p.broker).toBe("E*TRADE");
    expect(p.accounts).toHaveLength(1);
    expect(p.accounts[0]!.name).toBe("Stock plan (RSUs)");
    const acme = p.accounts[0]!.positions[0]!;
    expect(acme.symbol).toBe("ACME");
    expect(acme.shares).toBe(40);
    expect(acme.costPerShare).toBeCloseTo((25 * 80 + 15 * 120) / 40, 6);
    expect(p.notes!.join(" ")).toMatch(/160 ACME shares haven't vested/);
  });
  it("explains a stock plan file with nothing sellable", () => {
    const q = parsePortfolioCsv(
      [
        header,
        row([
          [0, "Grant"],
          [1, "ACME"],
          [7, "10"],
          [9, "0"],
        ]),
      ].join("\n"),
    );
    expect(q.error).toMatch(/no shares you can sell/);
  });
});

describe("live prices over stored closes", () => {
  const stored = new Map([
    ["AAA", { close: 100, date: "2026-12-17", dayChange: 0.01 }],
    ["BBB", { close: 50, date: "2026-12-22", dayChange: 0 }],
  ]);

  it("uses a live price from the same day or later, and never an older one", () => {
    const now = withLivePrices(stored, [
      { symbol: "AAA", day: "2026-12-23", price: 110, changePct: 0.02 },
      { symbol: "BBB", day: "2026-12-21", price: 40, changePct: -0.1 },
      { symbol: "CCC", day: "2026-12-23", price: 7, changePct: null },
    ]);
    expect(now.get("AAA")).toEqual({ close: 110, date: "2026-12-23", dayChange: 0.02 });
    expect(now.get("BBB")).toEqual(stored.get("BBB"));
    expect(now.get("CCC")?.close).toBe(7);
    expect(stored.get("AAA")?.close).toBe(100);
  });

  it("keeps the stored close when the live quote has no price yet", () => {
    const now = withLivePrices(stored, [
      { symbol: "AAA", day: "2026-12-23", price: null, changePct: null },
    ]);
    expect(now.get("AAA")).toEqual(stored.get("AAA"));
  });
});
