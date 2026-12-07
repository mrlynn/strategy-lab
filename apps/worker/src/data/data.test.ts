import { describe, expect, it } from "vitest";
import { AlpacaClient, alpacaBarDate, yearWindows } from "./alpaca";
import { compareAdjusted } from "./crosscheck";
import { savedBeforeClose } from "@strategy-lab/db";
import { getWorkerEnv } from "../env";
import { safeEnd } from "./ingest";
import { qualityWarnings } from "./quality";

function fakeFetch(pages: Record<string, unknown>[]) {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    const body = pages.shift() ?? {};
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("Alpaca client", () => {
  it("dates daily bars by the New York trading day", () => {
    expect(alpacaBarDate("2024-01-02T05:00:00Z")).toBe("2024-01-02");
    expect(alpacaBarDate("2024-07-01T04:00:00Z")).toBe("2024-07-01");
  });

  it("follows pagination and sends the key headers", async () => {
    const { impl, calls } = fakeFetch([
      {
        bars: { SPY: [{ t: "2024-01-02T05:00:00Z", o: 1, h: 2, l: 0.5, c: 1.5, v: 10 }] },
        next_page_token: "abc",
      },
      {
        bars: { SPY: [{ t: "2024-01-03T05:00:00Z", o: 2, h: 3, l: 1, c: 2.5, v: 20 }], QQQ: [] },
        next_page_token: null,
      },
    ]);
    const client = new AlpacaClient({ keyId: "k", secretKey: "s" }, impl);
    const out = await client.dailyBars(["SPY", "QQQ"], "2024-01-01", "2024-01-05");
    expect(out.SPY!.map((b) => b.date)).toEqual(["2024-01-02", "2024-01-03"]);
    expect(out.QQQ).toEqual([]);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toContain("page_token=abc");
    expect(calls[0]).toContain("adjustment=raw");
  });

  it("turns splits and dividends into corporate actions", async () => {
    const { impl } = fakeFetch([
      {
        corporate_actions: {
          forward_splits: [{ symbol: "XLK", ex_date: "2024-01-05", new_rate: 2, old_rate: 1 }],
          reverse_splits: [{ symbol: "ABC", ex_date: "2024-02-01", new_rate: 1, old_rate: 10 }],
          cash_dividends: [{ symbol: "SPY", ex_date: "2024-03-15", rate: 1.59 }],
        },
        next_page_token: null,
      },
    ]);
    const client = new AlpacaClient({ keyId: "k", secretKey: "s" }, impl);
    const out = await client.corporateActions(["SPY"], "2024-01-01", "2024-06-01");
    expect(out).toEqual([
      { symbol: "XLK", exDate: "2024-01-05", type: "split", ratio: 2 },
      { symbol: "ABC", exDate: "2024-02-01", type: "split", ratio: 0.1 },
      { symbol: "SPY", exDate: "2024-03-15", type: "dividend", amount: 1.59 },
    ]);
  });

  it("splits long ranges into yearly windows", () => {
    expect(yearWindows("2016-01-01", "2017-06-30")).toEqual([
      ["2016-01-01", "2016-12-31"],
      ["2017-01-01", "2017-06-30"],
    ]);
  });

  it("never asks the free plan for the last 15 minutes", () => {
    const now = new Date("2026-12-07T18:00:00Z");
    expect(safeEnd("2026-12-04", now)).toBe("2026-12-04");
    expect(safeEnd("2026-12-07", now)).toBe("2026-12-06");
  });
});

describe("data checks", () => {
  it("flags zero volume, gaps and unexplained jumps", () => {
    const w = qualityWarnings(
      "X",
      [
        { date: "2024-01-02", o: 100, h: 101, l: 99, c: 100, v: 0 },
        { date: "2024-01-12", o: 130, h: 131, l: 129, c: 130, v: 5 },
      ],
      [],
    );
    expect(w.join("\n")).toMatch(/zero volume/);
    expect(w.join("\n")).toMatch(/no bars between/);
    expect(w.join("\n")).toMatch(/30.0% away/);
  });

  it("compares our adjusted closes with another source", () => {
    const bars = [
      { date: "2024-01-02", o: 100, h: 100, l: 100, c: 100, v: 1 },
      { date: "2024-01-03", o: 98, h: 98, l: 98, c: 98, v: 1 },
    ];
    const good = compareAdjusted(
      "X",
      { bars, actions: [{ symbol: "X", exDate: "2024-01-03", type: "dividend", amount: 2 }] },
      [
        { date: "2024-01-02", adjClose: 98 },
        { date: "2024-01-03", adjClose: 98 },
      ],
      "tiingo",
    );
    expect(good.badDays).toEqual([]);
    const missing = compareAdjusted(
      "X",
      { bars, actions: [] },
      [
        { date: "2024-01-02", adjClose: 98 },
        { date: "2024-01-03", adjClose: 98 },
      ],
      "tiingo",
    );
    expect(missing.badDays[0]!.date).toBe("2024-01-02");
  });
});

describe("unfinished days", () => {
  it("stops at yesterday while the market is open, and includes today after 4:30 PM", () => {
    // 11:32 AM New York time on a Monday.
    expect(safeEnd("2026-12-07", new Date("2026-12-07T16:32:00Z"))).toBe("2026-12-06");
    // 5:00 PM New York time.
    expect(safeEnd("2026-12-07", new Date("2026-12-07T22:00:00Z"))).toBe(
      "2026-12-07T21:40:00.000Z",
    );
  });

  it("knows which stored bars were saved before their day closed", () => {
    expect(savedBeforeClose("2026-12-07", new Date("2026-12-07T16:32:00Z"))).toBe(true);
    expect(savedBeforeClose("2026-12-07", new Date("2026-12-07T21:31:00Z"))).toBe(false);
    // Summer: 4:45 PM EDT is 20:45 UTC.
    expect(savedBeforeClose("2026-07-07", new Date("2026-07-07T20:45:00Z"))).toBe(false);
    expect(savedBeforeClose("2026-07-07", new Date("2026-07-07T20:15:00Z"))).toBe(true);
    expect(savedBeforeClose("2016-03-11", new Date("2026-12-07T16:32:00Z"))).toBe(false);
  });

  it("flags a high far above the open and close", () => {
    const w = qualityWarnings(
      "SPY",
      [{ date: "2016-03-11", o: 201.26, h: 210.55, l: 199.5179, c: 202.76, v: 1 }],
      [],
    );
    expect(w.join("\n")).toMatch(/high \(210.55\)/);
  });
});

describe("worker env", () => {
  it("accepts ALPACA_API_SECRET as the secret's name", () => {
    const env = getWorkerEnv({ ALPACA_API_KEY_ID: "id", ALPACA_API_SECRET: "s" }, false);
    expect(env.alpaca).toEqual({ keyId: "id", secretKey: "s" });
  });
});
