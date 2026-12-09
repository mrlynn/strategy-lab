"use server";

import {
  dataCoverage,
  deleteConversation,
  enqueueJob,
  renameConversation,
  saveStrategyVersion,
} from "@strategy-lab/db";
import { compileIdea } from "@strategy-lab/engine";
import { withTestingDefaults } from "@strategy-lab/shared";
import { revalidatePath } from "next/cache";
import { getDb } from "@/lib/db";
import { ideaSchema } from "@/lib/ai/prompts";
import { requireSession } from "@/lib/session";
import { loadSettings } from "@/lib/settings";

export type IdeaRunOutcome =
  { ok: true; jobId: string; strategyId: string } | { ok: false; error: string };

/**
 * Saves a hunch's rules as a strategy and queues a backtest over every day all
 * its tickers have prices. The rules are compiled again here from the idea, so
 * nothing the browser sends is trusted as a strategy.
 */
export async function runIdea(input: unknown): Promise<IdeaRunOutcome> {
  await requireSession();
  const parsed = ideaSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Those rules don't look right. Ask again." };
  try {
    const compiled = compileIdea(parsed.data);
    const spec = withTestingDefaults(compiled.spec, (await loadSettings()).testing);
    const db = getDb();
    const syms = spec.universe.type === "symbols" ? spec.universe.symbols : [];
    const needed = [...new Set([...syms, spec.benchmark])];
    const cov = await dataCoverage(db, needed);
    const missing = needed.filter((s) => !cov.some((c) => c.symbol === s));
    if (missing.length)
      return {
        ok: false,
        error: `No stored prices for ${missing.join(", ")} yet. Open ${missing.length > 1 ? "their pages" : "its page"} once to download them, then try again.`,
      };
    const start = cov
      .map((c) => c.first)
      .sort()
      .at(-1)!;
    const end = cov.map((c) => c.last).sort()[0]!;
    if (start >= end)
      return { ok: false, error: "These tickers don't share any dates to test on." };
    const saved = await saveStrategyVersion(db, {
      name: `Idea: ${parsed.data.name}`.slice(0, 100),
      description: parsed.data.summary || "Written from a hunch by the research assistant.",
      spec,
      changeNote: "Written by the research assistant",
    });
    const { id } = await enqueueJob(
      db,
      "backtest",
      { strategyVersionId: saved.versionId.toHexString(), range: { start, end } },
      { maxAttempts: 1 },
    );
    revalidatePath("/runs");
    revalidatePath("/strategies");
    return { ok: true, jobId: id.toHexString(), strategyId: saved.strategyId.toHexString() };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Renames a saved Ask AI conversation. */
export async function renameChat(id: string, title: string): Promise<void> {
  await requireSession();
  if (!/^[a-f0-9]{24}$/.test(id)) return;
  await renameConversation(getDb(), id, String(title).slice(0, 120));
  revalidatePath("/assistant");
}

/** Deletes a saved Ask AI conversation for good. */
export async function deleteChat(id: string): Promise<void> {
  await requireSession();
  if (!/^[a-f0-9]{24}$/.test(id)) return;
  await deleteConversation(getDb(), id);
  revalidatePath("/assistant");
}
