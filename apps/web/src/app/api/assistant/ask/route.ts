import { ANSWER_LENGTHS, type AskEvent } from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { factsFor, factsText } from "@/lib/ai/facts";
import { aiStatus, chatStream, describeAiError, type ChatMessage } from "@/lib/ai/ollama";
import { askSystemPrompt } from "@/lib/ai/prompts";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  context: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("stock"), symbol: z.string().regex(/^[A-Za-z][A-Za-z.]{0,5}$/) }),
    z.object({ kind: z.literal("run"), runId: z.string().regex(/^[a-f0-9]{24}$/) }),
    z.object({ kind: z.literal("overview") }),
  ]),
  question: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(6000) }))
    .max(12)
    .default([]),
});

/**
 * Answers a question about a stock, a backtest or all of your stocks, using
 * only a fact sheet the app computes. Streams newline-delimited JSON events:
 * the fact sheet first, then the answer text as it's written.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { context, question, history } = parsed.data;
  if (context.kind === "stock") context.symbol = context.symbol.toUpperCase();

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: AskEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      try {
        const [status, sheet] = await Promise.all([aiStatus(), factsFor(context)]);
        if (!status.available || !status.model) {
          send({ type: "error", message: status.problem ?? "The local model isn't available." });
          return;
        }
        send({ type: "facts", sheet, model: status.model });
        const length = ANSWER_LENGTHS[status.settings.answerLength];
        if (!sheet.facts.length) {
          send({
            type: "error",
            message:
              context.kind === "stock"
                ? `There are no stored prices for ${context.symbol} yet. Open its page once to download them.`
                : "There's no data to explain yet.",
          });
          return;
        }
        const messages: ChatMessage[] = [
          {
            role: "system",
            content: `${askSystemPrompt(context, length.words)}\n\n${factsText(sheet)}`,
          },
          ...history.slice(-8),
          { role: "user", content: question },
        ];
        for await (const text of chatStream({
          model: status.model,
          messages,
          signal: req.signal,
          think: status.settings.think,
          // Thinking uses up tokens before the answer starts.
          maxTokens: length.maxTokens * (status.settings.think ? 3 : 1),
        }))
          send({ type: "text", text });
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
