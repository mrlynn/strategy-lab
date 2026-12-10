"use server";

import {
  addAlert,
  addNote,
  checkAlerts,
  deleteAlert,
  deleteNote,
  markAlertsSeen,
  rearmAlert,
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

export interface AlertInput {
  symbol: string;
  kind?: "price" | "move" | "vwap" | "volume";
  direction: "above" | "below";
  /** kind "price". */
  price?: number;
  /** kind "move": percent, e.g. 3 for 3%. */
  pct?: number;
  /** kind "volume": times normal. */
  ratio?: number;
  /** Price alerts: check during the day ("live", default) or at the close. */
  when?: "live" | "close";
  afterDate: string;
  note?: string;
}

/** Old call shape kept for existing callers: a price alert. */
export async function saveAlert(
  symbol: string,
  direction: "above" | "below",
  price: number,
  afterDate: string,
  note: string,
  when: "live" | "close" = "close",
): Promise<Outcome> {
  return saveAnyAlert({ symbol, kind: "price", direction, price, afterDate, note, when });
}

export async function saveAnyAlert(input: AlertInput): Promise<Outcome> {
  await requireSession();
  const sym = oneSymbol(input.symbol);
  if (!sym) return { ok: false, error: "Unknown ticker." };
  const kind = input.kind ?? "price";
  if (!["price", "move", "vwap", "volume"].includes(kind))
    return { ok: false, error: "Unknown alert type." };
  const direction = input.direction;
  if (direction !== "above" && direction !== "below")
    return { ok: false, error: "Pick above or below." };
  const price = Number(input.price);
  const pct = Number(input.pct);
  const ratio = Number(input.ratio);
  if (kind === "price" && (!(price > 0) || price > 1e7))
    return { ok: false, error: "Type a price, like 150." };
  if (kind === "move" && (!(pct > 0) || pct > 100))
    return { ok: false, error: "Type a move between 0.1% and 100%." };
  if (kind === "volume" && (!(ratio >= 1.2) || ratio > 50))
    return { ok: false, error: "Type how many times normal volume, between 1.2 and 50." };
  if (!isDay(input.afterDate)) return { ok: false, error: "Missing the last price date." };
  await addAlert(getDb(), {
    symbol: sym,
    kind,
    direction,
    price: kind === "price" ? Math.round(price * 100) / 100 : 0,
    ...(kind === "move" ? { pct: pct / 100 } : {}),
    ...(kind === "volume" ? { ratio } : {}),
    when: kind === "price" ? (input.when === "close" ? "close" : "live") : "live",
    afterDate: input.afterDate,
    note: (input.note ?? "").trim().slice(0, 500),
  });
  revalidatePath(`/stocks/${sym}`);
  revalidatePath("/watchlist");
  return { ok: true };
}

/** Turns a triggered alert back on, counting from today. */
export async function rearmAlertAction(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown alert." };
  await rearmAlert(getDb(), new ObjectId(id), new Date().toISOString().slice(0, 10));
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
