import type { Fact } from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { aiStatus, chatRound, describeAiError } from "@/lib/ai/ollama";
import { ideaSchema } from "@/lib/ai/prompts";
import { factLines } from "@/lib/ai/sheet";
import { checkFacts, checkIdea, type IdeaCheck } from "@/lib/idea-check";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ idea: ideaSchema, explain: z.boolean().default(true) });

export type IdeaCheckEvent =
  | { type: "check"; check: IdeaCheck; facts: Fact[] }
  | { type: "problem"; error: string; missing?: string[] }
  | { type: "text"; text: string }
  | { type: "model"; model: string }
  | { type: "error"; message: string }
  | { type: "done" };

const SYSTEM = `You explain a trading-rule test to a beginner who isn't a finance person. The app already ran the test and the overfitting checks; your job is to say in plain words what they mean.

Write 3 short paragraphs, about 150 words in all:
1. What the rules did against just holding, especially in the later years the rules weren't tuned on.
2. Whether the result looks overfit (fitted to the past by luck) and why, naming the checks that matter most.
3. What would make it more convincing, or what to watch if they paper-trade it.

Rules:
- Use only the numbered facts. Cite each number you use with its fact id in brackets, like [F3].
- Never do arithmetic of your own or invent numbers. Copy numbers exactly as the facts write them.
- Explain any finance word in a few plain words the first time (for example "overfit: the rules match old prices by luck").
- Don't tell them to buy or sell anything. Don't promise future results.
- No headings, no bullet lists.`;

/**
 * Tests an idea right away and checks it for overfitting, without saving
 * anything. Streams newline-delimited JSON: the full check first, then the
 * local model's plain-words reading of it (when a model is available).
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json({ error: "Those rules don't look right." }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: IdeaCheckEvent) =>
        controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        const outcome = await checkIdea(parsed.data.idea);
        if (!outcome.ok) {
          send({
            type: "problem",
            error: outcome.error,
            ...(outcome.missing ? { missing: outcome.missing } : {}),
          });
          return;
        }
        const facts = checkFacts(outcome.check);
        send({ type: "check", check: outcome.check, facts });
        if (!parsed.data.explain) return;
        const status = await aiStatus();
        if (!status.available || !status.model) return;
        send({ type: "model", model: status.model });
        for await (const ev of chatRound({
          model: status.model,
          think: false,
          maxTokens: 700,
          signal: req.signal,
          messages: [
            { role: "system", content: SYSTEM },
            {
              role: "user",
              content: `Idea: "${outcome.check.idea.name}"\n\nFacts:\n${factLines(facts)}\n\nExplain it.`,
            },
          ],
        }))
          if ("text" in ev) send({ type: "text", text: ev.text });
      } catch (e) {
        if (!req.signal.aborted) send({ type: "error", message: describeAiError(e) });
      } finally {
        send({ type: "done" });
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
