import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseAmount, tickerFrom } from "./common";
import { parseHouseIndex, parseHousePtr, pdfItems } from "./house";
import { parseSenatePtr, parseSenateSearch } from "./senate";

// Real, public reports downloaded from the House Clerk and the Senate eFD site.
const fx = (name: string) => readFileSync(join(import.meta.dirname, "fixtures", name));

describe("helpers", () => {
  it("reads amount ranges", () => {
    expect(parseAmount("$1,001 - $15,000")).toEqual({ min: 1001, max: 15000 });
    expect(parseAmount("Over $50,000,000")).toEqual({ min: 50_000_000, max: null });
    expect(parseAmount("")).toBeNull();
  });
  it("finds tickers in asset names", () => {
    expect(tickerFrom("Apple Inc. - Common Stock (AAPL)")).toBe("AAPL");
    expect(tickerFrom("Berkshire Hathaway Inc. New Common Stock (BRK/B)")).toBe("BRK.B");
    expect(tickerFrom("DIA - State Street SPDR Dow Jones Indust Avg ETF Trust NYSEARCA: DIA")).toBe(
      "DIA",
    );
    expect(tickerFrom("US Treasury Bill")).toBeUndefined();
  });
});

describe("House", () => {
  it("lists trade reports from the yearly index", () => {
    const rows = parseHouseIndex(fx("house-index-2026.txt").toString("utf8"));
    expect(rows.length).toBe(14);
    expect(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.filedDate))).toBe(true);
    const e = rows.find((r) => r.format === "electronic")!;
    expect(e.url).toMatch(/ptr-pdfs\/2026\/2\d{7}\.pdf$/);
    expect(e.memberKey).toMatch(/^house-[a-z]{2}-/);
  });

  it("reads an online-filed report, including a row split across pages", async () => {
    const trades = parseHousePtr(await pdfItems(new Uint8Array(fx("house-ptr-pelosi.pdf"))));
    expect(trades).toHaveLength(18);
    expect(trades.every((t) => t.owner === "spouse")).toBe(true);
    const tem = trades.find((t) => t.symbol === "TEM")!;
    expect(tem).toMatchObject({
      type: "buy",
      tradeDate: "2026-01-16",
      assetCode: "ST",
      copyable: true,
      amountMin: 50_001,
      amountMax: 100_000,
    });
    // Options are listed but not copied as stock purchases.
    const opt = trades.find((t) => t.symbol === "NVDA" && t.assetCode === "OP")!;
    expect(opt.copyable).toBe(false);
    expect(trades.filter((t) => t.type === "partial-sell").length).toBe(5);
  });

  it("reads a report filed by the member, with descriptions", async () => {
    const trades = parseHousePtr(await pdfItems(new Uint8Array(fx("house-ptr-hill.pdf"))));
    expect(trades.map((t) => t.symbol)).toEqual(["KD", "PFE", "SFL", "SOLV"]);
    expect(trades.every((t) => t.owner === "self" && t.type === "sell")).toBe(true);
    expect(trades[1]!.comment).toMatch(/tax loss/);
    expect(trades[1]!.amountText).toBe("$100,001 - $250,000");
  });

  it("handles funds listed as 'Other' and long descriptions over three pages", async () => {
    const trades = parseHousePtr(await pdfItems(new Uint8Array(fx("house-ptr-alford.pdf"))));
    expect(trades).toHaveLength(9);
    const dia = trades.find((t) => t.symbol === "DIA")!;
    expect(dia.assetCode).toBe("OT");
    expect(dia.copyable).toBe(true);
    expect(trades.find((t) => t.assetName === "Invesco QQQ")!.copyable).toBe(false);
  });
});

describe("Senate", () => {
  it("reads the search results", () => {
    const { rows, total } = parseSenateSearch(
      JSON.parse(fx("senate-search.json").toString("utf8")),
    );
    expect(total).toBe(152);
    expect(rows[0]).toMatchObject({
      name: "Tommy Tuberville",
      filedDate: "2026-12-07",
      format: "electronic",
      memberKey: "senate-tuberville-thomas",
    });
    expect(rows.some((r) => r.format === "paper")).toBe(true);
  });

  it("reads a report's transactions table", () => {
    const paul = parseSenatePtr(fx("senate-ptr-paul.html").toString("utf8"));
    expect(paul).toHaveLength(3);
    expect(paul[0]).toMatchObject({
      symbol: "NVDA",
      type: "buy",
      owner: "self",
      copyable: true,
      tradeDate: "2026-11-05",
    });
    const hick = parseSenatePtr(fx("senate-ptr-hickenlooper.html").toString("utf8"));
    expect(hick.map((t) => t.type)).toEqual(["partial-sell", "partial-sell", "sell"]);
    expect(hick[0]!.owner).toBe("spouse");
  });

  it("takes the ticker from the name when the ticker column is empty", () => {
    const t = parseSenatePtr(fx("senate-ptr-tuberville.html").toString("utf8"));
    expect(t.map((x) => x.symbol)).toEqual(["AAPL", "GOOGL", "ORCL"]);
    expect(t[0]!.assetName).toBe("Apple Inc. - Common Stock");
    expect(t[2]!.owner).toBe("joint");
  });
});
