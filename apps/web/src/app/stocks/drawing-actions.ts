"use server";

import { addDrawing, clearDrawings, deleteDrawing, updateDrawing } from "@strategy-lab/db";
import { checkDrawing, parseTickers, type ChartDrawing } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

const oneSymbol = (s: string) => {
  const parsed = parseTickers(s).symbols;
  return parsed.length === 1 ? parsed[0]! : null;
};

/*
 * No revalidatePath here on purpose: the chart keeps its own copy of the
 * drawings, so saving one doesn't reload the page and reset the chart.
 */

export async function saveDrawing(
  symbol: string,
  drawing: Omit<ChartDrawing, "id">,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  await requireSession();
  const sym = oneSymbol(symbol);
  if (!sym) return { ok: false, error: "Unknown ticker." };
  const checked = checkDrawing(drawing);
  if (!checked.ok) return checked;
  const id = await addDrawing(getDb(), sym, checked.drawing);
  return { ok: true, id: id.toHexString() };
}

export async function editDrawing(
  id: string,
  patch: { label?: string; color?: string; extend?: boolean },
): Promise<void> {
  await requireSession();
  if (!ObjectId.isValid(id)) return;
  const clean: { label?: string; color?: string; extend?: boolean } = {};
  if (typeof patch.label === "string") clean.label = patch.label.trim().slice(0, 60);
  if (typeof patch.color === "string" && /^#[0-9a-fA-F]{6}$/.test(patch.color))
    clean.color = patch.color;
  if (typeof patch.extend === "boolean") clean.extend = patch.extend;
  await updateDrawing(getDb(), new ObjectId(id), clean);
}

export async function removeDrawing(id: string): Promise<void> {
  await requireSession();
  if (!ObjectId.isValid(id)) return;
  await deleteDrawing(getDb(), new ObjectId(id));
}

export async function removeAllDrawings(symbol: string): Promise<void> {
  await requireSession();
  const sym = oneSymbol(symbol);
  if (sym) await clearDrawings(getDb(), sym);
}
