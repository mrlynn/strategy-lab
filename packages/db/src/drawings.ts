import { ObjectId, type Db } from "mongodb";
import type { ChartDrawing } from "@strategy-lab/shared";
import { COLLECTIONS } from "./collections";

/** A trend line, price level or Fibonacci drawn on a stock's chart. */
export interface ChartDrawingDoc extends Omit<ChartDrawing, "id"> {
  _id: ObjectId;
  symbol: string;
  createdAt: Date;
}

export function chartDrawingsCollection(db: Db) {
  return db.collection<ChartDrawingDoc>(COLLECTIONS.chartDrawings);
}

export function drawingView(d: ChartDrawingDoc): ChartDrawing {
  return {
    id: d._id.toHexString(),
    kind: d.kind,
    points: d.points.map((p) => ({ date: p.date, price: p.price })),
    ...(d.extend != null ? { extend: d.extend } : {}),
    ...(d.label ? { label: d.label } : {}),
    color: d.color,
  };
}

export async function listDrawings(db: Db, symbol: string): Promise<ChartDrawingDoc[]> {
  return chartDrawingsCollection(db).find({ symbol }).sort({ createdAt: 1 }).toArray();
}

export async function addDrawing(
  db: Db,
  symbol: string,
  drawing: Omit<ChartDrawing, "id">,
  now = new Date(),
): Promise<ObjectId> {
  const _id = new ObjectId();
  await chartDrawingsCollection(db).insertOne({ _id, symbol, ...drawing, createdAt: now });
  return _id;
}

/** Change a drawing's label, color or "keep going right" switch. */
export async function updateDrawing(
  db: Db,
  id: ObjectId,
  patch: Partial<Pick<ChartDrawing, "label" | "color" | "extend" | "points">>,
): Promise<void> {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, ""> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    if (k === "label" && v === "") $unset.label = "";
    else $set[k] = v;
  }
  if (!Object.keys($set).length && !Object.keys($unset).length) return;
  await chartDrawingsCollection(db).updateOne(
    { _id: id },
    {
      ...(Object.keys($set).length ? { $set } : {}),
      ...(Object.keys($unset).length ? { $unset } : {}),
    },
  );
}

export async function deleteDrawing(db: Db, id: ObjectId): Promise<void> {
  await chartDrawingsCollection(db).deleteOne({ _id: id });
}

export async function clearDrawings(db: Db, symbol: string): Promise<number> {
  return (await chartDrawingsCollection(db).deleteMany({ symbol })).deletedCount;
}
