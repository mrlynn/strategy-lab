import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SavedTurn } from "@strategy-lab/shared";
import {
  addAiUsage,
  appendTurn,
  getAiUsage,
  createConversation,
  deleteConversation,
  getBriefing,
  getConversation,
  latestBriefing,
  listConversations,
  MAX_SAVED_TURNS,
  renameConversation,
  saveBriefing,
} from "./ai";
import { ensureCollections } from "./setup";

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
  db = client.db(`strategy_lab_ai_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
});

afterAll(async () => {
  await db.dropDatabase();
  await client.close();
  await mongod?.stop();
});

const turn = (q: string, lastFact: string | null = "F2"): SavedTurn => ({
  question: q,
  answer: `Answer to ${q} [F1]`,
  steps: ["Looking at what you own"],
  datasets: [],
  next: [],
  lastFact,
  model: "qwen4:latest",
  at: "2026-12-09T08:00:00.000Z",
});

describe("saved conversations", () => {
  it("creates, appends, lists, renames and deletes", async () => {
    const id = await createConversation(db, {
      title: "How spread out is my money?",
      context: { kind: "general" },
      sheetTitle: "Ask anything",
      asOf: "2026-12-08",
    });
    // An empty chat isn't listed until it has an answer.
    expect(await listConversations(db)).toEqual([]);
    const facts = [
      { id: "F1", label: "a", value: "1" },
      { id: "F2", label: "b", value: "2" },
    ];
    expect(await appendTurn(db, id, turn("one"), facts, "2026-12-08")).toBe(true);
    await appendTurn(
      db,
      id,
      { ...turn("two", "F3"), draft: "Initial overview [F1]", quickModel: "small-local-model" },
      [...facts, { id: "F3", label: "c", value: "3" }],
      null,
    );
    const c = await getConversation(db, id);
    expect(c?.turns.map((t) => t.question)).toEqual(["one", "two"]);
    expect(c?.facts).toHaveLength(3);
    expect(c?.turns[1]).toMatchObject({
      draft: "Initial overview [F1]",
      quickModel: "small-local-model",
    });
    expect(c?.turns[0]?.draft).toBeUndefined();
    expect(c?.asOf).toBe("2026-12-08");
    const list = await listConversations(db);
    expect(list).toEqual([
      expect.objectContaining({ id, turns: 2, title: "How spread out is my money?" }),
    ]);
    await renameConversation(db, id, "  My risk  ");
    expect((await getConversation(db, id))?.title).toBe("My risk");
    await deleteConversation(db, id);
    expect(await getConversation(db, id)).toBeNull();
    expect(await appendTurn(db, id, turn("x"), [], null)).toBe(false);
    expect(await getConversation(db, "not-an-id")).toBeNull();
  });

  it("keeps only the newest turns", async () => {
    const id = await createConversation(db, {
      title: "long",
      context: { kind: "stock", symbol: "NVDA" },
      sheetTitle: "NVDA",
      asOf: null,
    });
    for (let i = 0; i < MAX_SAVED_TURNS + 3; i++) await appendTurn(db, id, turn(`q${i}`), [], null);
    const c = await getConversation(db, id);
    expect(c?.turns).toHaveLength(MAX_SAVED_TURNS);
    expect(c?.turns[0]!.question).toBe("q3");
  });
});

describe("briefings", () => {
  it("keeps one per trading day and the last two weeks", async () => {
    for (let d = 1; d <= 16; d++) {
      const asOf = `2026-11-${String(d).padStart(2, "0")}`;
      await saveBriefing(db, {
        asOf,
        answer: `Day ${d}`,
        steps: [],
        facts: [],
        datasets: [],
        next: [],
        model: "qwen4",
      });
    }
    expect((await latestBriefing(db))?.answer).toBe("Day 16");
    expect(await getBriefing(db, "2026-11-01")).toBeNull();
    expect((await getBriefing(db, "2026-11-03"))?.answer).toBe("Day 3");
  });

  it("keeps the market hub's story apart from Today's briefing", async () => {
    const b = { steps: [], facts: [], datasets: [], next: [], model: "qwen4" };
    await saveBriefing(
      db,
      { ...b, asOf: "2026-11-16", answer: "Market day 16" },
      new Date(),
      "market",
    );
    expect((await getBriefing(db, "2026-11-16"))?.answer).toBe("Day 16");
    expect((await getBriefing(db, "2026-11-16", "market"))?.answer).toBe("Market day 16");
    expect((await latestBriefing(db))?.answer).toBe("Day 16");
    expect((await latestBriefing(db, "market"))?.asOf).toBe("2026-11-16");
    // Saving market stories doesn't prune Today's.
    for (let d = 1; d <= 15; d++)
      await saveBriefing(
        db,
        { ...b, asOf: `2026-10-${String(d).padStart(2, "0")}`, answer: "m" },
        new Date(),
        "market",
      );
    expect((await getBriefing(db, "2026-11-03"))?.answer).toBe("Day 3");
  });

  it("adds up cloud spend per month", async () => {
    expect((await getAiUsage(db, "2026-11")).costUsd).toBe(0);
    await addAiUsage(db, { costUsd: 0.004, inputTokens: 20000, outputTokens: 900 }, "2026-11");
    await addAiUsage(db, { costUsd: 0.006, inputTokens: 30000, outputTokens: 1100 }, "2026-11");
    const u = await getAiUsage(db, "2026-11");
    expect(u.costUsd).toBeCloseTo(0.01);
    expect(u.questions).toBe(2);
    expect(u.outputTokens).toBe(2000);
    expect((await getAiUsage(db, "2026-10")).questions).toBe(0);
  });
});
