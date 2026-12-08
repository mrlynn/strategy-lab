"use server";

import {
  addMyStocks,
  addRsuGrant,
  deleteRsuGrant,
  enqueueJob,
  setRsuManualPrice,
  updateRsuGrant,
} from "@strategy-lab/db";
import { findDate, parseTickers, parseVestingSchedule } from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { nyDate } from "@/lib/ny";
import { requireSession } from "@/lib/session";

export type Outcome = { ok: true; id?: string; queued?: boolean } | { ok: false; error: string };

function refresh(symbol?: string) {
  for (const p of ["/holdings", "/holdings/awards", "/stocks", "/today"]) revalidatePath(p);
  if (symbol) revalidatePath(`/stocks/${encodeURIComponent(symbol)}`);
}

interface GrantForm {
  symbol: string;
  grantDate: string;
  name: string;
  schedule: string;
}

function readForm(f: GrantForm) {
  const { symbols } = parseTickers(f.symbol);
  if (symbols.length !== 1) return { error: "Type one ticker, like MSFT." } as const;
  let grantDate: string | null = null;
  if (f.grantDate.trim()) {
    const d = findDate(f.grantDate);
    if (!d) return { error: "Couldn't read the grant date. Try 1-Mar-2026." } as const;
    grantDate = d.date;
  }
  if (f.schedule.length > 20_000) return { error: "That schedule is too long." } as const;
  const parsed = parseVestingSchedule(f.schedule);
  if (parsed.problems.length) return { error: parsed.problems[0]! } as const;
  return {
    input: {
      symbol: symbols[0]!,
      grantDate,
      name: f.name.trim().slice(0, 80) || null,
      vests: parsed.vests,
    },
  } as const;
}

export async function saveGrantAction(id: string | null, form: GrantForm): Promise<Outcome> {
  await requireSession();
  const r = readForm(form);
  if ("error" in r) return { ok: false, error: r.error! };
  const db = getDb();
  let savedId = id;
  if (id) {
    if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown award." };
    if (!(await updateRsuGrant(db, new ObjectId(id), r.input)))
      return { ok: false, error: "That award no longer exists." };
  } else {
    savedId = await addRsuGrant(db, r.input);
  }
  // Put the ticker on My stocks so its prices download (if the market has any).
  const queued = await addMyStocks(db, [r.input.symbol]);
  if (queued.length) await enqueueJob(db, "add-stocks", { symbols: queued }, { maxAttempts: 2 });
  refresh(r.input.symbol);
  return { ok: true, id: savedId!, queued: queued.length > 0 };
}

export async function setManualPriceAction(id: string, price: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown award." };
  const t = price.replace(/[$,\s]/g, "");
  const n = t ? Number(t) : null;
  if (n != null && !(Number.isFinite(n) && n > 0))
    return { ok: false, error: "Price must be a number above zero, or empty to clear it." };
  const ok = await setRsuManualPrice(getDb(), new ObjectId(id), n, nyDate());
  refresh();
  return ok ? { ok: true } : { ok: false, error: "That award no longer exists." };
}

export async function removeGrantAction(id: string): Promise<Outcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown award." };
  await deleteRsuGrant(getDb(), new ObjectId(id));
  refresh();
  return { ok: true };
}
