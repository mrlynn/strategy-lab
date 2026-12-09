import { getBriefing, saveBriefing } from "@strategy-lab/db";
import {
  ANSWER_LENGTHS,
  type AskEvent,
  type ChartDataset,
  type NextStep,
} from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { answerWithLookups } from "@/lib/ai/agent";
import { factsText, generalFacts } from "@/lib/ai/facts";
import { aiStatus, describeAiError } from "@/lib/ai/ollama";
import { askSystemPrompt } from "@/lib/ai/prompts";
import { answerSource, type AnswerSource } from "@/lib/ai/provider";
import { Sheet } from "@/lib/ai/sheet";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const BRIEFING_ASK = (asOf: string) =>
  `Write my short morning briefing for the ${asOf} close. Look up: the market and sectors, what I own, today's rule signals, and Congress trades in my biggest holding if I own anything. Then:
- one bold line that sums up the day for me,
- a few bullets: how the market did, the biggest moves in what I own and what they meant in dollars, any rule signals to look at, any Congress trades in my stocks,
- one chart (what I own, or the market and sectors).
Keep it under about 150 words. Skip anything with nothing to report.`;

/**
 * The Today page's morning briefing: written once per trading day by the
 * local model with the same lookups as Ask AI, then kept. Streams the same
 * events as /api/assistant/ask; a briefing already made for that day is
 * just sent back.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const force = new URL(req.url).searchParams.get("force") === "1";

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const seen = {
        answer: "",
        steps: [] as string[],
        datasets: [] as ChartDataset[],
        next: [] as NextStep[],
      };
      const send = (e: AskEvent) => {
        if (e.type === "text") seen.answer += e.text;
        else if (e.type === "retract") seen.answer = "";
        else if (e.type === "step") seen.steps.push(e.text);
        else if (e.type === "facts-add") {
          seen.datasets.push(...(e.datasets ?? []));
          seen.next.push(...(e.steps ?? []));
        }
        controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      };
      let source: AnswerSource | null = null;
      try {
        const db = getDb();
        const sheet = new Sheet();
        const [status, base] = await Promise.all([aiStatus(), generalFacts(sheet)]);
        if (!base.asOf) {
          send({ type: "error", message: "No prices stored yet, so there's nothing to brief on." });
          return;
        }
        const cached = force ? null : await getBriefing(db, base.asOf);
        if (cached) {
          send({
            type: "facts",
            sheet: { title: "Morning briefing", asOf: cached.asOf, facts: cached.facts },
            model: cached.model,
          });
          for (const s of cached.steps) send({ type: "step", text: s });
          send({ type: "facts-add", facts: [], datasets: cached.datasets, steps: cached.next });
          send({ type: "text", text: cached.answer });
          send({ type: "done" });
          return;
        }
        source = await answerSource(db, status, () => sheet.facts);
        if (source.problem) {
          send({ type: "error", message: source.problem });
          return;
        }
        send({
          type: "facts",
          sheet: { ...base, facts: [...sheet.facts] },
          model: source.label,
          ...(source.cloud ? { cloud: true } : {}),
        });
        await answerWithLookups({
          model: status.model ?? "",
          think: false,
          maxTokens: ANSWER_LENGTHS.normal.maxTokens,
          system: `${askSystemPrompt({ kind: "general" }, 150)}\n\n${factsText(base)}`,
          history: [],
          question: BRIEFING_ASK(base.asOf),
          sheet,
          signal: req.signal,
          send,
          ...(source.round ? { round: source.round } : {}),
        });
        if (seen.answer.trim())
          await saveBriefing(db, {
            asOf: base.asOf,
            answer: seen.answer,
            steps: seen.steps,
            facts: sheet.facts,
            datasets: seen.datasets,
            next: seen.next,
            model: source.label,
          });
        send({ type: "done" });
      } catch (e) {
        if (!req.signal.aborted) send({ type: "error", message: describeAiError(e) });
      } finally {
        await source?.finish().catch(() => {});
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
