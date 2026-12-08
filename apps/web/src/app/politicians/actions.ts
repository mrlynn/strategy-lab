"use server";

import {
  createPot,
  enqueueJob,
  followPolitician,
  getPolitician,
  unfollowPolitician,
} from "@strategy-lab/db";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { nyDate } from "@/lib/ny";
import { requireSession } from "@/lib/session";

type Outcome = { ok: true } | { ok: false; error: string };

/** Download new reports now (and prices for these people's stocks). */
export async function checkForReports(memberKeys?: string[]): Promise<Outcome> {
  await requireSession();
  const db = getDb();
  await enqueueJob(db, "refresh-politicians", memberKeys?.length ? { memberKeys } : {}, {
    dedupeKey: `refresh-politicians:manual:${new Date().toISOString().slice(0, 15)}`,
    maxAttempts: 1,
  });
  revalidatePath("/politicians");
  return { ok: true };
}

export async function followAction(memberKey: string): Promise<Outcome> {
  await requireSession();
  const db = getDb();
  const p = await getPolitician(db, memberKey);
  if (!p) return { ok: false, error: "No trades on file for this person." };
  await followPolitician(db, { memberKey, memberName: p.memberName, chamber: p.chamber });
  // Fetch prices for their tickers so the what-ifs work.
  await enqueueJob(db, "refresh-politicians", { memberKeys: [memberKey] }, { maxAttempts: 1 });
  revalidatePath("/politicians");
  revalidatePath(`/politicians/${memberKey}`);
  return { ok: true };
}

export async function unfollowAction(memberKey: string): Promise<Outcome> {
  await requireSession();
  await unfollowPolitician(getDb(), memberKey);
  revalidatePath("/politicians");
  revalidatePath(`/politicians/${memberKey}`);
  return { ok: true };
}

export type CopyPotOutcome = { ok: true; potId: string } | { ok: false; error: string };

/** A play-money pot that copies one person's reported trades from today on. */
export async function startCopyPot(input: {
  memberKey: string;
  amount: number;
  perBuy: number;
  includeFamily: boolean;
}): Promise<CopyPotOutcome> {
  await requireSession();
  const db = getDb();
  const p = await getPolitician(db, input.memberKey);
  if (!p) return { ok: false, error: "No trades on file for this person." };
  if (!Number.isFinite(input.amount) || input.amount < 100 || input.amount > 10_000_000)
    return { ok: false, error: "Enter a pot size between $100 and $10,000,000." };
  if (!Number.isFinite(input.perBuy) || input.perBuy < 10 || input.perBuy > input.amount)
    return {
      ok: false,
      error: "The amount per purchase must be at least $10 and no more than the pot.",
    };
  try {
    const potId = await createPot(db, {
      name: `Copy ${p.memberName}`,
      amount: Math.round(input.amount * 100) / 100,
      startDate: nyDate(),
      sleeves: [
        {
          strategyId: "",
          strategyVersionId: "",
          strategyVersion: 0,
          name: `Copy ${p.memberName}`,
          weight: 100,
          copy: {
            members: [{ memberKey: p.memberKey, memberName: p.memberName }],
            perBuy: input.perBuy,
            includeFamily: input.includeFamily,
          },
        },
      ],
    });
    await followPolitician(db, {
      memberKey: p.memberKey,
      memberName: p.memberName,
      chamber: p.chamber,
    });
    await enqueueJob(db, "refresh-politicians", { memberKeys: [p.memberKey] }, { maxAttempts: 1 });
    revalidatePath("/pots");
    return { ok: true, potId: potId.toHexString() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
