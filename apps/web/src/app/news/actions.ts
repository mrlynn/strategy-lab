"use server";

import { enqueueJob } from "@strategy-lab/db";
import { parseTickers } from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

type Outcome = { ok: true } | { ok: false; error: string };

const tenMinutes = () => new Date().toISOString().slice(0, 15);

/** Fetch one stock's news now (a longer stretch, plus news around politicians' trades). */
export async function checkNewsFor(symbol: string): Promise<Outcome> {
  await requireSession();
  const s = parseTickers(symbol).symbols[0];
  if (!s) return { ok: false, error: "That isn't a ticker." };
  await enqueueJob(
    getDb(),
    "refresh-news",
    { symbols: [s], deep: true },
    { dedupeKey: `refresh-news:${s}:manual:${tenMinutes()}`, maxAttempts: 1 },
  );
  revalidatePath(`/stocks/${s}`);
  return { ok: true };
}

/** Fetch news for everything you follow now, instead of waiting for the evening. */
export async function checkAllNews(): Promise<Outcome> {
  await requireSession();
  await enqueueJob(
    getDb(),
    "refresh-news",
    {},
    { dedupeKey: `refresh-news:manual:${tenMinutes()}`, maxAttempts: 1 },
  );
  revalidatePath("/news");
  return { ok: true };
}
