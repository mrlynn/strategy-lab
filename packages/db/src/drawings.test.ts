import { MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ensureCollections } from "./setup";
import {
  addDrawing,
  clearDrawings,
  deleteDrawing,
  drawingView,
  listDrawings,
  updateDrawing,
} from "./drawings";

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
  db = client.db(`strategy_lab_drawings_test_${process.pid}`);
  await db.dropDatabase();
  await ensureCollections(db);
}, 120_000);

afterAll(async () => {
  await db?.dropDatabase();
  await client?.close();
  await mongod?.stop();
});

describe("chart drawings", () => {
  it("saves, lists per ticker, edits, deletes and clears", async () => {
    const level = await addDrawing(db, "NVDA", {
      kind: "level",
      points: [{ date: "2026-01-05", price: 150 }],
      color: "#0A84FF",
    });
    await addDrawing(db, "NVDA", {
      kind: "trend",
      points: [
        { date: "2026-01-05", price: 140 },
        { date: "2026-02-05", price: 160 },
      ],
      extend: true,
      color: "#FF9F0A",
    });
    await addDrawing(db, "AAPL", {
      kind: "level",
      points: [{ date: "2026-01-05", price: 200 }],
      color: "#0A84FF",
    });

    const nvda = await listDrawings(db, "NVDA");
    expect(nvda.map((d) => d.kind)).toEqual(["level", "trend"]);
    expect(drawingView(nvda[1]!)).toMatchObject({ kind: "trend", extend: true });

    await updateDrawing(db, level, { label: "Bought here", color: "#30D158" });
    let v = drawingView((await listDrawings(db, "NVDA"))[0]!);
    expect(v).toMatchObject({ label: "Bought here", color: "#30D158" });
    await updateDrawing(db, level, { label: "" });
    v = drawingView((await listDrawings(db, "NVDA"))[0]!);
    expect(v.label).toBeUndefined();

    await deleteDrawing(db, level);
    expect(await listDrawings(db, "NVDA")).toHaveLength(1);
    expect(await clearDrawings(db, "NVDA")).toBe(1);
    expect(await listDrawings(db, "NVDA")).toHaveLength(0);
    expect(await listDrawings(db, "AAPL")).toHaveLength(1);
  });
});
