import "server-only";
import { addAiUsage, getAiUsage } from "@strategy-lab/db";
import type { Fact } from "@strategy-lab/shared";
import type { Db } from "mongodb";
import { claudeRound, cloudKeyPresent, cloudLabel, type CloudCost } from "./claude";
import type { AiStatus, RoundFn } from "./ollama";
import { cloudRedactor } from "./privacy";

export interface AnswerSource {
  /** Shown to the person, e.g. "qwen4:latest" or "Claude Haiku 5.5 (cloud)". */
  label: string;
  cloud: boolean;
  /** Undefined means the local model (Ollama). */
  round?: RoundFn;
  /** Why the cloud model wasn't used this time, when it's switched on. */
  notice?: string;
  /** Why nothing can answer (no local model and no cloud). */
  problem?: string;
  /** Records what this answer cost (cloud only). */
  finish: () => Promise<void>;
}

/**
 * Who writes this answer: the cloud model when it's switched on, has a key and
 * is under this month's cap; otherwise the local model on the Mac.
 */
export async function answerSource(
  db: Db,
  status: AiStatus,
  facts: () => readonly Fact[],
  localOnly = false,
): Promise<AnswerSource> {
  const cloud = status.settings.cloud;
  const local = (notice?: string): AnswerSource => ({
    label: status.model ?? "the local model",
    cloud: false,
    ...(notice ? { notice } : {}),
    ...(!status.available || !status.model
      ? { problem: status.problem ?? "The local model isn't available." }
      : {}),
    finish: async () => {},
  });
  if (localOnly || cloud.provider === "off") return local();
  if (!cloudKeyPresent())
    return local(
      "The cloud model is switched on, but ANTHROPIC_API_KEY isn't in .env.local, so this was answered on your computer.",
    );
  const usage = await getAiUsage(db);
  if (usage.costUsd >= cloud.monthlyCap)
    return local(
      `This month's cloud limit ($${cloud.monthlyCap.toFixed(2)}) is used up, so this was answered on your computer. It starts again on the 1st, or you can raise it in Settings.`,
    );
  const total: CloudCost = { costUsd: 0, inputTokens: 0, outputTokens: 0 };
  const which = cloud.provider;
  return {
    label: cloudLabel(which),
    cloud: true,
    round: claudeRound(which, {
      onCost: (c) => {
        total.costUsd += c.costUsd;
        total.inputTokens += c.inputTokens;
        total.outputTokens += c.outputTokens;
      },
      redact: cloudRedactor(facts, cloud.hideAmounts),
    }),
    finish: async () => {
      if (total.inputTokens || total.outputTokens) await addAiUsage(db, total);
    },
  };
}
