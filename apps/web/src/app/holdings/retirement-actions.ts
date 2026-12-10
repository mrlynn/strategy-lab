"use server";

import {
  deleteRetirementAccount,
  deleteRetirementStatement,
  enqueueJob,
  lastBarDates,
  renameRetirementAccount,
  saveRetirementStatement,
} from "@strategy-lab/db";
import {
  RETIREMENT_ACCOUNT_TYPES,
  RETIREMENT_ACCOUNT_TYPE_KEYS,
  indexStandIn,
} from "@strategy-lab/shared";
import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { nyDate } from "@/lib/ny";
import { requireSession } from "@/lib/session";

export type RetirementOutcome =
  | { ok: true; accountId?: string; replaced?: boolean; downloading?: string[] }
  | { ok: false; error: string };

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const money = z.number().finite().min(-1e10).max(1e10);

const segmentSchema = z.object({
  index: z.string().max(80),
  type: z.enum(["standard", "step-up", "dual-direction", "dual-step-up", "other"]),
  years: z.number().int().min(0).max(30).nullable(),
  buffer: z.number().min(0).max(1).nullable(),
  cap: z.number().min(0).max(50).nullable(),
  maturity: date.nullable(),
  startDate: date.nullable(),
  startIndexValue: z.number().positive().nullable(),
  invested: money.nullable(),
});

const positionSchema = z.object({
  name: z.string().trim().min(1, "Every holding needs a name.").max(160),
  kind: z.enum(["segment", "fund", "cash", "other"]),
  value: money,
  symbol: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z][A-Z0-9.]{0,5}$/, "A ticker is 1 to 6 letters, like VFIAX.")
    .nullable(),
  shares: z.number().positive().max(1e9).nullable(),
  segment: segmentSchema.nullable(),
});

const saveSchema = z.object({
  accountId: z.string().nullable(),
  name: z.string().trim().min(1, "Give the account a name.").max(80),
  provider: z.string().trim().max(80).nullable(),
  accountType: z.enum(RETIREMENT_ACCOUNT_TYPE_KEYS as [string, ...string[]]),
  product: z.string().trim().max(120).nullable(),
  isAnnuity: z.boolean(),
  numberMasked: z
    .string()
    .regex(/^••\d{4}$/)
    .nullable(),
  asOf: date,
  periodStart: date.nullable(),
  value: money.refine((v) => v >= 0, "The total value can't be negative."),
  cashValue: money.nullable(),
  contributionsTotal: money.nullable(),
  contributionsPeriod: money.nullable(),
  positions: z.array(positionSchema).max(120),
  fileName: z.string().max(120).nullable(),
  source: z.enum(["pdf", "manual"]),
});

export type SaveRetirementInput = z.input<typeof saveSchema>;

function refresh() {
  for (const p of ["/holdings", "/holdings/retirement", "/today"]) revalidatePath(p);
}

export async function saveRetirementAction(input: SaveRetirementInput): Promise<RetirementOutcome> {
  await requireSession();
  const parsed = saveSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0]!;
    const where = i.path.join(".");
    return {
      ok: false,
      error: /^(asOf)$/.test(where)
        ? "Fill in the statement date."
        : /^value$/.test(where)
          ? "Fill in the account's total value."
          : i.message.length < 90
            ? i.message
            : "Something on the form isn't filled in right.",
    };
  }
  const d = parsed.data;
  if (d.asOf > nyDate()) return { ok: false, error: "The statement date is in the future." };
  if (d.accountId && !ObjectId.isValid(d.accountId))
    return { ok: false, error: "Unknown account." };
  const db = getDb();
  let saved;
  try {
    saved = await saveRetirementStatement(
      db,
      d.accountId ? new ObjectId(d.accountId) : null,
      {
        name: d.name,
        provider: d.provider || null,
        accountType: d.accountType as keyof typeof RETIREMENT_ACCOUNT_TYPES,
        product: d.product || null,
        isAnnuity: d.isAnnuity,
        numberMasked: d.numberMasked,
      },
      {
        asOf: d.asOf,
        periodStart: d.periodStart,
        value: d.value,
        cashValue: d.cashValue,
        contributionsTotal: d.contributionsTotal,
        contributionsPeriod: d.contributionsPeriod,
        positions: d.positions.map((p) => ({ ...p, symbol: p.symbol || null })),
        fileName: d.fileName,
        source: d.source,
      },
    );
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Couldn't save." };
  }

  // Prices for funds with a ticker and for each segment's index stand-in.
  const wanted = [
    ...new Set(
      d.positions.flatMap((p) => [
        ...(p.symbol ? [p.symbol] : []),
        ...(p.segment?.index
          ? [indexStandIn(p.segment.index)].filter((s): s is string => !!s)
          : []),
      ]),
    ),
  ];
  const last = wanted.length ? await lastBarDates(db, wanted) : {};
  const missing = wanted.filter((s) => !last[s]);
  const today = nyDate();
  for (const symbol of missing)
    await enqueueJob(
      db,
      "look-up-stock",
      { symbol },
      { dedupeKey: `look-up:${symbol}:${today}`, maxAttempts: 1 },
    );
  refresh();
  return { ok: true, accountId: saved.accountId, replaced: saved.replaced, downloading: missing };
}

export async function deleteRetirementStatementAction(id: string): Promise<RetirementOutcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown statement." };
  await deleteRetirementStatement(getDb(), new ObjectId(id));
  refresh();
  return { ok: true };
}

export async function deleteRetirementAccountAction(id: string): Promise<RetirementOutcome> {
  await requireSession();
  if (!ObjectId.isValid(id)) return { ok: false, error: "Unknown account." };
  await deleteRetirementAccount(getDb(), new ObjectId(id));
  refresh();
  return { ok: true };
}

export async function renameRetirementAccountAction(
  id: string,
  name: string,
): Promise<RetirementOutcome> {
  await requireSession();
  const n = name.trim().slice(0, 80);
  if (!ObjectId.isValid(id) || !n) return { ok: false, error: "Give the account a name." };
  const ok = await renameRetirementAccount(getDb(), new ObjectId(id), n);
  refresh();
  return ok ? { ok: true } : { ok: false, error: "That account no longer exists." };
}
