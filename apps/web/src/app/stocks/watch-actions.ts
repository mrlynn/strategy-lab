"use server";

import {
  addAlert,
  addNote,
  checkAlerts,
  deleteAlert,
  deleteNote,
  markAlertsSeen,
} from "@strategy-lab/db";
import { parseTickers } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

type Outcome = { ok: true } | { ok: false; error: string };

const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const oneSymbol = (s: string) => {
  const parsed = parseTickers(s).symbols;
  return parsed.length === 1 ? parsed[0]! : null;
};

export async function saveNote(symbol: string, date: string, text: string): Promise<Outcome> {
  await requireSession();
  const sym = oneSymbol(symbol);
  const body = text.trim();
  if (!sym) return { ok: false, error: "Unknown ticker." };
  if (!isDay(date)) return { ok: false, error: "Pick a date." };
  if (!body) return { ok: false, error: "Write something first." };
  if (body.length > 2000) return { ok: false, error: "Keep notes under 2,000 characters." };
  await addNote(getDb(), { symbol: sym, date, text: body });
  revalidatePath(`/stocks/${sym}`);
  return { ok: true };
}

export async function removeNote(symbol: string, id: string): Promise<void> {
  await requireSession();
  if (!ObjectId.isValid(id)) return;
  await deleteNote(getDb(), new ObjectId(id));
  revalidatePath(`/stocks/${symbol}`);
}

export async function saveAlert(
  symbol: string,
  direction: "above" | "below",
  price: number,
  afterDate: string,
  note: string,
): Promise<Outcome> {
  await requireSession();
  const sym = oneSymbol(symbol);
  if (!sym) return { ok: false, error: "Unknown ticker." };
  if (direction !== "above" && direction !== "below")
    return { ok: false, error: "Pick above or below." };
  if (!(price > 0) || price > 1e7) return { ok: false, error: "Type a price, like 150." };
  if (!isDay(afterDate)) return { ok: false, error: "Missing the last price date." };
  await addAlert(getDb(), {
    symbol: sym,
    direction,
    price: Math.round(price * 100) / 100,
    afterDate,
    note: note.trim().slice(0, 500),
  });
  revalidatePath(`/stocks/${sym}`);
  revalidatePath("/watchlist");
  return { ok: true };
}

export async function removeAlert(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown alert." };
  await deleteAlert(getDb(), new ObjectId(id));
  revalidatePath("/watchlist");
  return { ok: true };
}

/** Checks alerts against the prices already stored (the evening refresh also does this). */
export async function checkAlertsNow(): Promise<Outcome> {
  await requireSession();
  await checkAlerts(getDb());
  revalidatePath("/watchlist");
  revalidatePath("/today");
  return { ok: true };
}

export async function dismissAlerts(): Promise<Outcome> {
  await requireSession();
  await markAlertsSeen(getDb());
  revalidatePath("/today");
  return { ok: true };
}
