import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MongoClient, type Db } from "mongodb";
import { MongoMemoryServer } from "mongodb-memory-server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  ensureCollections,
  followPolitician,
  listFollowedPoliticians,
  listPoliticianFilings,
  listPoliticianTrades,
  listPoliticians,
  politicianDataStatus,
  politicianSuggestions,
  searchPoliticianTrades,
  politicianSymbols,
  saveFiling,
  getPoliticianPhoto,
  politicianPhotosCollection,
  profileFor,
} from "@strategy-lab/db";
import { cachePhotos } from "./photos";
import { refreshPoliticians } from "./refresh";

/** Stand-in portrait bytes: enough to pass the "is this an image" check. */
const JPEG = new Uint8Array(800).fill(7);

const fx = (name: string) => readFileSync(join(import.meta.dirname, "fixtures", name));

/** A zip with one stored (uncompressed) file, enough for the House index. */
function zipOne(name: string, data: Uint8Array): Uint8Array {
  const n = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(n.length, 28);
  central.writeUInt32LE(0, 42);
  const cdStart = 30 + n.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(46 + n.length, 12);
  end.writeUInt32LE(cdStart, 16);
  return Buffer.concat([local, n, data, central, n, end]);
}

/** Stands in for the House and Senate sites. */
function fakeSites() {
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url}`);
    if (url.endsWith("/2026FD.zip"))
      return new Response(zipOne("2026FD.txt", fx("house-index-2026.txt")));
    if (url.includes("/ptr-pdfs/")) return new Response(fx("house-ptr-hill.pdf"));
    if (url.endsWith("/search/home/") && method === "GET")
      return new Response('<input name="csrfmiddlewaretoken" value="tok">', {
        headers: { "Set-Cookie": "csrftoken=abc; Path=/" },
      });
    if (url.endsWith("/search/home/")) {
      expect(String(init?.body)).toContain("prohibition_agreement=1");
      return new Response("ok", { headers: { "Set-Cookie": "sessionid=s1; Path=/" } });
    }
    if (url.endsWith("/search/report/data/")) {
      expect((init?.headers as Record<string, string>).Cookie).toContain("sessionid=s1");
      const start = Number(new URLSearchParams(String(init?.body)).get("start"));
      const page = JSON.parse(fx("senate-search.json").toString("utf8"));
      return Response.json(start === 0 ? page : { ...page, data: [] });
    }
    if (url.includes("/search/view/ptr/")) return new Response(fx("senate-ptr-paul.html"));
    if (url.includes("congress-legislators/legislators-current"))
      return new Response(fx("legislators-sample.json"));
    // Rand Paul has a portrait; nobody else does in this sample.
    if (url.endsWith("/congress/225x275/P000603.jpg"))
      return new Response(JPEG, { headers: { "Content-Type": "image/jpeg" } });
    return new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { fetchFn, calls };
}

let mongod: MongoMemoryServer | undefined;
let client: MongoClient;
let db: Db;

beforeAll(async () => {
  let uri = process.env.MONGODB_TEST_URI;
  if (!uri) {
    mongod = await MongoMemoryServer.create();
    uri = mongod.getUri();
  }
  client = await MongoClient.connect(uri);
  db = client.db(`strategy_lab_politicians_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
});

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

describe("refreshPoliticians", () => {
  it("downloads and reads new House and Senate reports, then only new ones next time", async () => {
    const sites = fakeSites();
    const opts = {
      fromYear: 2026,
      dataStart: "2016-01-01",
      tradingDate: "2026-12-08",
      fetchFn: sites.fetchFn,
      pauseMs: 0,
    };
    const r = await refreshPoliticians(db, opts);
    // 14 House reports, all online-filed (each served the same 4-trade sample here).
    expect(r.house).toMatchObject({ checked: 14, added: 14, trades: 56, paper: 0, failed: 0 });
    // 13 Senate rows: 12 online (each served Rand Paul's 3 trades), 1 paper.
    expect(r.senate).toMatchObject({ checked: 13, added: 12, trades: 36, paper: 1, failed: 0 });
    expect(r.prices?.skipped).toMatch(/Alpaca/);
    // Party and official names from the members list.
    expect(r.members?.matched).toBeGreaterThan(3);
    const [paul] = await listPoliticianTrades(db, { memberKeys: ["senate-paul-rand"] });
    expect(paul).toMatchObject({ party: "R", memberName: "Rand Paul" });
    expect(paul?.photoId).toBe("P000603");
    // Photos: stored in MongoDB for people who have one, initials for the rest.
    expect(r.members?.photos?.stored).toBe(1);
    expect(r.members?.photos?.missing).toBe((r.members?.matched ?? 0) - 1);
    const [tuberville] = await listPoliticianTrades(db, {
      memberKeys: ["senate-tuberville-thomas"],
    });
    expect(tuberville?.photoId).toBeUndefined();
    const photo = await getPoliticianPhoto(db, "p000603");
    expect(photo?.data?.buffer.byteLength).toBe(800);
    expect(photo?.attribution).toMatch(/public domain/);
    expect((await profileFor(db, "senate-paul-rand"))?.photo?.source).toBe("unitedstates");
    const people = await listPoliticians(db, { memberKeys: ["senate-paul-rand"] });
    expect(people[0]?.photoId).toBe("P000603");
    const sugg = await politicianSuggestions(db, "rand paul");
    expect(sugg.people[0]?.photoId).toBe("P000603");

    const status = await politicianDataStatus(db);
    expect(status).toMatchObject({ filings: 27, trades: 92, paperFilings: 1, fromYear: 2026 });

    const trades = await listPoliticianTrades(db, { memberKeys: ["senate-tuberville-thomas"] });
    expect(trades[0]).toMatchObject({
      chamber: "senate",
      memberName: "Tommy Tuberville",
      disclosedDate: "2026-12-07",
      symbol: "NVDA",
      lateDays: 28, // the newest trade, 11/09
    });

    // A second run only reads what's new: nothing, and no photo is downloaded again.
    sites.calls.length = 0;
    const again = await refreshPoliticians(db, opts);
    expect(again.house.added + again.senate.added).toBe(0);
    expect(sites.calls.filter((c) => c.includes("ptr"))).toHaveLength(0);
    expect(sites.calls.filter((c) => c.endsWith(".jpg"))).toHaveLength(0);
    expect(again.members?.photos?.checked).toBe(0);
    const [stillPaul] = await listPoliticianTrades(db, { memberKeys: ["senate-paul-rand"] });
    expect(stillPaul?.photoId).toBe("P000603");
  });

  it("summarises people and follows them", async () => {
    const people = await listPoliticians(db);
    expect(people.length).toBeGreaterThan(10);
    const p = people.find((x) => x.memberKey === "senate-paul-rand")!;
    expect(p).toMatchObject({ trades: 3, buys: 3, sells: 0, topSymbols: ["NVDA"] });
    await followPolitician(db, {
      memberKey: p.memberKey,
      memberName: p.memberName,
      chamber: p.chamber,
    });
    await followPolitician(db, {
      memberKey: p.memberKey,
      memberName: p.memberName,
      chamber: p.chamber,
    });
    expect(await listFollowedPoliticians(db)).toHaveLength(1);
    expect(await politicianSymbols(db, [p.memberKey])).toEqual(["NVDA"]);
    const filings = await listPoliticianFilings(db, { memberKey: "senate-paul-rand" });
    expect(filings[0]!.tradeCount).toBe(3);
  });

  it("searches trade lines and people", async () => {
    const all = await searchPoliticianTrades(db, {});
    expect(all.total).toBe(92);
    // Every word must match: a name and a ticker.
    const paulNvda = await searchPoliticianTrades(db, { q: "paul nvda" });
    expect(paulNvda.total).toBe(3);
    // A state finds the people who represent it.
    const ky = await searchPoliticianTrades(db, { q: "ky", pageSize: 200 });
    expect(ky.total).toBeGreaterThan(0);
    expect(ky.rows.some((r) => r.memberName.includes("Paul"))).toBe(true);
    // Company names match too, case-insensitive.
    expect((await searchPoliticianTrades(db, { q: "nvidia", side: "buy" })).total).toBe(36);
    expect((await searchPoliticianTrades(db, { q: "nvidia", side: "sell" })).total).toBe(0);
    expect(
      (await searchPoliticianTrades(db, { party: "R", chamber: "senate" })).total,
    ).toBeGreaterThan(0);
    expect(
      (await searchPoliticianTrades(db, { minAmount: 100_001 })).rows.every(
        (r) => r.amountMin >= 100_001,
      ),
    ).toBe(true);
    // Paging and sorting.
    const p2 = await searchPoliticianTrades(db, { pageSize: 10, page: 2, sort: "amount" });
    expect(p2.rows).toHaveLength(10);
    expect(p2.rows[0]!.amountMin).toBeGreaterThanOrEqual(p2.rows[9]!.amountMin);
    const beyond = await searchPoliticianTrades(db, { pageSize: 50, page: 99 });
    expect(beyond.page).toBe(2);
    // Regex characters are taken literally.
    expect((await searchPoliticianTrades(db, { q: "(.*" })).total).toBe(0);

    const people = await listPoliticians(db, { q: "NVDA" });
    expect(people.map((p) => p.memberKey)).toContain("senate-paul-rand");
    const byName = await listPoliticians(db, { sort: "name" });
    expect(byName.length).toBeGreaterThan(5);

    const s = await politicianSuggestions(db, "nv");
    expect(s.stocks[0]).toMatchObject({ symbol: "NVDA" });
    const s2 = await politicianSuggestions(db, "rand");
    expect(s2.people[0]).toMatchObject({ memberKey: "senate-paul-rand", party: "R" });
  });

  it("doesn't double count an amended report that repeats the original", async () => {
    const base = {
      chamber: "senate" as const,
      memberKey: "senate-test-amy",
      memberName: "Amy Test",
      format: "electronic" as const,
      url: "https://example.test",
      status: "parsed" as const,
      tradeCount: 0,
      fetchedAt: new Date(),
    };
    const line = {
      chamber: "senate" as const,
      memberKey: "senate-test-amy",
      memberName: "Amy Test",
      assetName: "Apple",
      symbol: "AAPL",
      copyable: true,
      type: "buy" as const,
      owner: "self" as const,
      tradeDate: "2026-11-01",
      amountMin: 1001,
      amountMax: 15000,
      amountText: "$1,001 - $15,000",
      url: "https://example.test",
    };
    await saveFiling(db, { ...base, _id: "senate-orig", disclosedDate: "2026-11-20" }, [
      { ...line, disclosedDate: "2026-11-20", lateDays: 19 },
    ]);
    const n = await saveFiling(
      db,
      { ...base, _id: "senate-amend", disclosedDate: "2026-11-25" },
      [
        { ...line, disclosedDate: "2026-11-25", lateDays: 24 },
        {
          ...line,
          symbol: "MSFT",
          assetName: "Microsoft",
          disclosedDate: "2026-11-25",
          lateDays: 24,
        },
      ],
      { amendment: true },
    );
    expect(n).toBe(1);
    const all = await listPoliticianTrades(db, { memberKeys: ["senate-test-amy"] });
    expect(all.map((t) => t.symbol).sort()).toEqual(["AAPL", "MSFT"]);
  });
});

describe("cachePhotos", () => {
  it("tries the mirror, then Congress.gov with its credit line, and refuses non-images", async () => {
    await politicianPhotosCollection(db).deleteMany({
      _id: { $in: ["A000001", "B000002", "C000003"] },
    });
    const calls: string[] = [];
    const fetchFn = (async (input: string | URL) => {
      const url = String(input);
      calls.push(url);
      // A000001: the first host is down, the mirror has it.
      if (url.startsWith("https://unitedstates.github.io/")) throw new Error("connect refused");
      if (url.includes("raw.githubusercontent.com") && url.endsWith("A000001.jpg"))
        return new Response(JPEG, { headers: { "Content-Type": "image/jpeg" } });
      // B000002: only Congress.gov has a picture.
      if (url.startsWith("https://api.congress.gov/v3/member/B000002"))
        return Response.json({
          member: {
            depiction: {
              imageUrl: "https://www.congress.gov/img/member/b000002_200.jpg",
              attribution: '<a href="https://x">Courtesy U.S. House Office of Photography</a>',
            },
          },
        });
      if (url === "https://www.congress.gov/img/member/b000002_200.jpg")
        return new Response(JPEG, { headers: { "Content-Type": "image/jpeg" } });
      // C000003: Congress.gov answers with a web page, not an image.
      if (url.startsWith("https://api.congress.gov/v3/member/C000003"))
        return Response.json({ member: { depiction: { imageUrl: "https://x.test/c.html" } } });
      if (url === "https://x.test/c.html")
        return new Response("<html></html>", { headers: { "Content-Type": "text/html" } });
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    const { report, photos } = await cachePhotos(
      db,
      [
        { bioguide: "a000001", name: "A" },
        { bioguide: "B000002", name: "B" },
        { bioguide: "C000003", name: "C" },
        { bioguide: "not-an-id", name: "Nobody" },
      ],
      { fetchFn, congressGovKey: "KEY" },
    );
    expect(report).toMatchObject({ checked: 3, stored: 2, fromCongressGov: 1, failed: 1 });
    expect(photos.get("A000001")?.source).toBe("unitedstates");
    expect(photos.get("B000002")).toEqual({
      source: "congress.gov",
      attribution: "Courtesy U.S. House Office of Photography",
    });
    expect(photos.has("C000003")).toBe(false);
    expect((await getPoliticianPhoto(db, "B000002"))?.sourceUrl).toContain("congress.gov");
    expect(calls.some((c) => c.includes("not-an-id"))).toBe(false);
  });
});
