import { ANSWER_LENGTHS, type AskEvent } from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { answerWithLookups } from "@/lib/ai/agent";
import { factsFor, factsText } from "@/lib/ai/facts";
import { aiStatus, describeAiError } from "@/lib/ai/ollama";
import { askSystemPrompt } from "@/lib/ai/prompts";
import { Sheet } from "@/lib/ai/sheet";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  context: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("stock"), symbol: z.string().regex(/^[A-Za-z][A-Za-z.]{0,5}$/) }),
    z.object({ kind: z.literal("run"), runId: z.string().regex(/^[a-f0-9]{24}$/) }),
    z.object({ kind: z.literal("overview") }),
    z.object({ kind: z.literal("general") }),
  ]),
  question: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) }))
    .max(12)
    .default([]),
  /**
   * The conversation's facts so far (from earlier answers' lookups), so ids
   * keep meaning the same thing. When present the app doesn't rebuild the sheet.
   */
  priorFacts: z
    .array(
      z.object({
        id: z.string().regex(/^F\d+$/),
        label: z.string().max(400),
        value: z.string().max(2000),
        hint: z.string().max(600).optional(),
        source: z.string().max(60).optional(),
      }),
    )
    .max(400)
    .optional(),
  /** Charts made earlier in the conversation, so new chart ids keep counting. */
  chartCount: z.number().int().min(0).max(10_000).default(0),
});

/**
 * Answers a question about a stock, a backtest, all of your stocks or anything
 * at all, using only facts the app computes: a starting fact sheet plus
 * whatever the model looks up with its read-only tools. Streams
 * newline-delimited JSON events: the sheet, each lookup as it runs and the
 * facts it added, then the answer text as it's written.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { context, question, history, priorFacts, chartCount } = parsed.data;
  if (context.kind === "stock") context.symbol = context.symbol.toUpperCase();

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: AskEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        const sheet = new Sheet(priorFacts ?? [], chartCount);
        const [status, base] = await Promise.all([
          aiStatus(),
          priorFacts?.length ? null : factsFor(context, sheet),
        ]);
        if (!status.available || !status.model) {
          send({ type: "error", message: status.problem ?? "The local model isn't available." });
          return;
        }
        const view = {
          title: base?.title ?? (context.kind === "general" ? "Ask anything" : "This conversation"),
          asOf: base?.asOf ?? null,
          facts: sheet.facts,
        };
        send({ type: "facts", sheet: { ...view, facts: [...view.facts] }, model: status.model });
        if (!sheet.facts.length && context.kind === "stock") {
          send({
            type: "error",
            message: `There are no stored prices for ${context.symbol} yet. Open its page once to download them.`,
          });
          return;
        }
        const length = ANSWER_LENGTHS[status.settings.answerLength];
        await answerWithLookups({
          model: status.model,
          think: status.settings.think,
          // Thinking uses up tokens before the answer starts.
          maxTokens: length.maxTokens * (status.settings.think ? 3 : 1),
          system: `${askSystemPrompt(context, length.words)}\n\n${factsText(view)}`,
          history: history.slice(-8),
          question,
          sheet,
          signal: req.signal,
          send,
        });
        send({ type: "done" });
      } catch (e) {
        if (!req.signal.aborted) send({ type: "error", message: describeAiError(e) });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
