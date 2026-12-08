import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MongoClient, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ensureCollections,
  followedNewsSymbols,
  getNewsRollup,
  insertMissingBars,
  listNews,
  myStocksCollection,
  politicianTradesCollection,
} from "@strategy-lab/db";
import { describeFiling, htmlToText, newsReaction, type NewsItem } from "@strategy-lab/shared";
import { analyzeItem } from "./analyze";
import { politicianWindows, refreshNews } from "./refresh";
import {
  AlpacaNews,
  SecClient,
  filingHeadline,
  parseForm4,
  recentFilings,
  tidyName,
} from "./sources";

const fx = (name: string) => readFileSync(join(import.meta.dirname, "fixtures", name), "utf8");

describe("Form 4 (real SND filings)", () => {
  it("reads an officer's open-market sales, with the title from the remarks", () => {
    const trades = parseForm4(fx("form4-0001709934-26-000020.xml"));
    const sales = trades.filter((t) => t.code === "S");
    expect(sales.length).toBe(3);
    expect(sales[0]).toMatchObject({
      name: "James Douglas Young",
      role: "Executive Vice President, General Counsel and Secretary",
      date: "2026-08-20",
      shares: 25716,
      price: 4.83,
      acquired: false,
    });
    expect(describeFiling({ form: "4", accession: "x", insider: trades })).toMatch(
      /sold on the open market 25,716 shares at \$4\.83, about \$124,208.*sell for many reasons/,
    );
  });

  it("reads awards as awards, not purchases", () => {
    const trades = parseForm4(fx("form4-0001315758-26-000017.xml"));
    expect(trades.length).toBeGreaterThan(0);
    expect(trades.every((t) => t.code === "A")).toBe(true);
    expect(describeFiling({ form: "4", accession: "x", insider: trades })).toMatch(
      /isn't a purchase or sale/,
    );
  });

  it("tidies names written last-name first", () => {
    expect(tidyName("YOUNG JAMES DOUGLAS")).toBe("James Douglas Young");
    expect(tidyName("Young James Douglas")).toBe("James Douglas Young");
    expect(tidyName("BLACKROCK INC.")).toBe("Blackrock Inc.");
  });
});

describe("SEC filing list", () => {
  const sub = JSON.parse(fx("sec-snd-submissions.json"));
  it("keeps news-worthy forms and Form 4s, drops routine ones", () => {
    const list = recentFilings(sub, "2026-06-01");
    const forms = new Set(list.map((f) => f.form));
    expect(forms.has("8-K")).toBe(true);
    expect(forms.has("4")).toBe(true);
    expect(forms.has("10-Q")).toBe(true);
    expect(forms.has("SCHEDULE 13G/A")).toBe(true);
    expect(forms.has("144")).toBe(true);
    expect(forms.has("S-8")).toBe(false);
    const results = list.find((f) => f.items.includes("2.02"))!;
    expect(filingHeadline("Smart Sand, Inc.", results)).toBe(
      "Smart Sand: quarterly or yearly results",
    );
    expect(filingHeadline("Smart Sand, Inc.", { form: "10-Q", items: [] })).toBe(
      "Smart Sand filed its quarterly report",
    );
  });

  it("turns an 8-K into readable text", () => {
    const text = htmlToText(fx("8k-0001529628-26-000120.htm"));
    expect(text).toMatch(/Item 7\.01/);
    expect(text).not.toMatch(/<[a-z]/i);
  });
});

describe("politicianWindows", () => {
  it("merges overlapping windows around trade dates", () => {
    const w = politicianWindows([
      { tradeDate: "2026-08-10", type: "buy" },
      { tradeDate: "2026-08-01", type: "buy" },
      { tradeDate: "2026-03-01", type: "sell" },
    ]);
    expect(w).toEqual([
      { from: "2026-06-17", to: "2026-08-17" },
      { from: "2026-01-15", to: "2026-03-08" },
    ]);
  });
});

describe("newsReaction", () => {
  const dates = [
    "2026-11-06",
    "2026-11-09",
    "2026-11-10",
    "2026-11-11",
    "2026-11-12",
    "2026-11-13",
    "2026-11-16",
  ];
  const closes = [10, 10, 10, 11, 11.5, 12, 12.5];
  it("counts news before the close toward that day", () => {
    const r = newsReaction(new Date("2026-11-11T14:03:00Z"), dates, closes)!;
    expect(r.day).toBe("2026-11-11");
    expect(r.oneDay).toBeCloseTo(0.1);
    expect(r.fiveDay).toBeNull();
  });
  it("counts news after the 4pm close toward the next day", () => {
    const r = newsReaction(new Date("2026-11-10T21:02:00Z"), dates, closes)!;
    expect(r.day).toBe("2026-11-11");
  });
  it("counts weekend news toward Monday", () => {
    const r = newsReaction(new Date("2026-11-07T15:00:00Z"), dates, closes)!;
    expect(r.day).toBe("2026-11-09");
    expect(r.fiveDay).toBeCloseTo(0.2);
  });
});

// ---------- With a database and fake services ----------

/** Made-up articles in Alpaca's format. */
const alpacaBody = {
  news: [
    {
      id: 2,
      headline: "Smart Sand Reports Third Quarter Results",
      author: "",
      created_at: "2026-11-11T14:03:07Z",
      summary: "Revenue of $112.3 million and net income of $8.4 million.",
      content:
        "<p>Smart Sand reported revenue of $112.3 million and net income of $8.4 million.</p>",
      url: "https://example.com/q3",
      symbols: ["SND"],
      source: "fiscal.ai",
    },
    {
      id: 1,
      headline: "Frac sand demand roundup",
      created_at: "2026-11-02T12:00:00Z",
      summary: "Several suppliers mentioned.",
      url: "https://example.com/roundup",
      symbols: ["SND", "USLM"],
      source: "benzinga",
    },
  ],
  next_page_token: null,
};

function fakeServices() {
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    if (url.includes("data.alpaca.markets/v1beta1/news")) return Response.json(alpacaBody);
    if (url.endsWith("company_tickers.json"))
      return Response.json({ "0": { cik_str: 1529628, ticker: "SND", title: "Smart Sand, Inc." } });
    if (url.includes("/submissions/CIK0001529628.json"))
      return new Response(fx("sec-snd-submissions.json"));
    if (url.includes("/Archives/") && url.endsWith(".xml"))
      return new Response(fx("form4-0001709934-26-000020.xml"));
    if (url.includes("/Archives/")) return new Response(fx("8k-0001529628-26-000120.htm"));
    if (url.endsWith("/api/tags")) return Response.json({ models: [{ name: "qwen4:latest" }] });
    if (url.endsWith("/api/chat")) {
      const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
      const isRollup = body.messages[0]!.content.includes("numbered list of recent news");
      const content = isRollup
        ? {
            score: 1,
            confidence: "medium",
            headline: "Results beat and insiders sold some shares.",
            summary: "Revenue was $112.3 million [N1]. An officer sold shares [N2].",
            bullCase: ["Profit is growing [N1]"],
            bearCase: ["An officer sold shares [N2]"],
            watchFor: [],
            politicians:
              "Before the purchase the company reported results [N1]. Nobody can know why.",
          }
        : {
            summary:
              "Smart Sand made $8.4 million on $112.3 million of revenue, or $999 per share.",
            whyItMatters: "Profit shows the business is working.",
            topic: "earnings",
            aboutTheCompany: true,
            impacts: [
              {
                symbol: "SND",
                leaning: "positive",
                strength: "moderate",
                horizon: "months",
                confidence: "medium",
                reasoning: "Investors like profits.",
                counterCase: "One quarter is a small sample.",
              },
            ],
            terms: [{ term: "Net income", meaning: "Profit after all costs." }],
          };
      return Response.json({ message: { content: JSON.stringify(content) } });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { calls, fetchFn };
}

let mongod: MongoMemoryServer;
let client: MongoClient;
let db: Db;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  client = await MongoClient.connect(mongod.getUri());
  db = client.db("news-test");
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await client?.close();
  await mongod?.stop();
});

describe("refreshNews", () => {
  it("fetches articles and filings, has the AI read them, and writes a roll-up", async () => {
    const { calls, fetchFn } = fakeServices();
    const now = new Date("2026-11-20T23:00:00Z");
    await insertMissingBars(
      db,
      "SND",
      ["2026-11-06", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-12"].map((date, i) => ({
        date,
        o: 4,
        h: 4,
        l: 4,
        c: 4 + i * 0.1,
        v: 1000,
      })),
      "test",
    );
    await politicianTradesCollection(db).insertOne({
      chamber: "house",
      memberKey: "house-xx-doe-jane",
      memberName: "Jane Doe",
      filingId: "house:1",
      symbol: "SND",
      assetName: "Smart Sand",
      copyable: true,
      type: "buy",
      owner: "self",
      tradeDate: "2026-11-14",
      disclosedDate: "2026-11-18",
      lateDays: 4,
      amountMin: 1001,
      amountMax: 15000,
      amountText: "$1,001 - $15,000",
      url: "https://example.com",
    } as never);
    const report = await refreshNews(db, {
      symbols: ["SND"],
      deep: true,
      now,
      alpaca: new AlpacaNews({ keyId: "k", secretKey: "s" }, fetchFn),
      sec: new SecClient("StrategyLab test@example.com", fetchFn),
      ollamaFetch: fetchFn,
    });
    expect(report.warnings).toEqual([]);
    expect(report.model).toBe("qwen4:latest");
    expect(report.newItems).toBeGreaterThan(5);
    // The SEC was asked with the contact header and politely.
    expect(calls.some((c) => c.includes("company_tickers.json"))).toBe(true);

    const items = await listNews(db, { symbols: ["SND"], limit: 200 });
    const article = items.find((i) => i._id === "alpaca:2") as NewsItem;
    expect(article.ai?.impacts[0]).toMatchObject({ symbol: "SND", leaning: "positive" });
    // $999 per share isn't in the article: flagged.
    expect(article.ai?.unsupportedNumbers).toEqual(["$999"]);
    expect(article.outlet).toMatch(/press release/);
    const insider = items.find((i) => i.kind === "insider");
    expect(insider?.plain).toMatch(/sold on the open market/);
    expect(items.some((i) => i.filing?.form === "8-K")).toBe(true);

    const rollup = (await getNewsRollup(db, "SND"))!;
    expect(rollup.score).toBe(1);
    expect(rollup.politicians).toMatch(/Nobody can know/);
    expect(rollup.citedItemIds.length).toBe(2);
    expect(rollup.itemIds[0]).toBe(rollup.citedItemIds[0]);

    // A second run with nothing new reads nothing again.
    const again = await refreshNews(db, {
      symbols: ["SND"],
      now,
      alpaca: new AlpacaNews({ keyId: "k", secretKey: "s" }, fetchFn),
      ollamaFetch: fetchFn,
    });
    expect(again.newItems).toBe(0);
    expect(again.rollups).toBe(0);
  }, 60_000);

  it("keeps working without the AI", async () => {
    const { fetchFn } = fakeServices();
    const down = (async (input: string | URL, init?: RequestInit) =>
      String(input).includes("11434")
        ? Promise.reject(new TypeError("fetch failed"))
        : fetchFn(input, init)) as typeof fetch;
    const report = await refreshNews(db, {
      symbols: ["SND"],
      now: new Date("2026-11-21T23:00:00Z"),
      alpaca: new AlpacaNews({ keyId: "k", secretKey: "s" }, down),
      ollamaFetch: down,
    });
    expect(report.model).toBeNull();
    expect(report.aiProblem).toMatch(/Ollama isn't running/);
  });

  it("lists the tickers you follow", async () => {
    await myStocksCollection(db).insertOne({ symbol: "AAPL", status: "ready" } as never);
    expect(await followedNewsSymbols(db)).toContain("AAPL");
  });
});

describe("analyzeItem", () => {
  it("keeps only the tickers asked about", async () => {
    const { fetchFn } = fakeServices();
    const ai = await analyzeItem({
      model: "m",
      item: {
        _id: "x",
        source: "benzinga",
        kind: "article",
        symbols: ["AAPL"],
        publishedAt: new Date(),
        headline: "h",
        url: "u",
        fetchedAt: new Date(),
      },
      symbols: [{ symbol: "AAPL" }],
      reaction: null,
      fetchImpl: fetchFn,
    });
    // The fake answers about SND; it's re-labelled as the one asked about.
    expect(ai.impacts.map((i) => i.symbol)).toEqual(["AAPL"]);
  });
});
