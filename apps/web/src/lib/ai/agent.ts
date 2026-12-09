import "server-only";
import type { AskEvent } from "@strategy-lab/shared";
import {
  chatJson,
  chatRound,
  NoToolSupportError,
  type ChatMessage,
  type RoundFn,
  type ToolCall,
} from "./ollama";
import type { Sheet } from "./sheet";
import { planSchema, runTool, stepText, toolDefinitions } from "./tools";

/** Most lookups one question may make, so a confused model can't wander. */
export const MAX_LOOKUPS = 6;
const MAX_ROUNDS = 5;

export interface AnswerOptions {
  model: string;
  think: boolean;
  /** Per model reply. */
  maxTokens: number;
  system: string;
  history: ChatMessage[];
  question: string;
  sheet: Sheet;
  signal?: AbortSignal;
  send: (e: AskEvent) => void;
  /** Where replies come from: the local model unless a cloud model is switched on. */
  round?: RoundFn;
}

/**
 * Answers one question, letting the model look things up first. Each round the
 * model either asks for lookups (which run, add facts to the sheet and go back
 * to it) or writes the answer, which is streamed as it's written. Models that
 * can't use tools fall back to a JSON plan: pick the lookups, run them, answer.
 */
export async function answerWithLookups(o: AnswerOptions): Promise<void> {
  const messages: ChatMessage[] = [
    { role: "system", content: o.system },
    ...o.history,
    { role: "user", content: o.question },
  ];
  const tools = toolDefinitions();
  let used = 0;
  for (let i = 0; i < MAX_ROUNDS; i++) {
    const allowTools = used < MAX_LOOKUPS && i < MAX_ROUNDS - 1;
    let text = "";
    let calls: ToolCall[] = [];
    let raw: unknown;
    const round = o.round ?? chatRound;
    try {
      for await (const ev of round({
        model: o.model,
        messages,
        ...(allowTools ? { tools } : {}),
        think: o.think,
        maxTokens: o.maxTokens,
        ...(o.signal ? { signal: o.signal } : {}),
      })) {
        if ("text" in ev) {
          text += ev.text;
          o.send({ type: "text", text: ev.text });
        } else {
          calls = ev.calls;
          raw = ev.raw;
        }
      }
    } catch (e) {
      if (e instanceof NoToolSupportError && !o.round && i === 0 && !text) return answerWithPlan(o);
      throw e;
    }
    if (!calls.length) return;
    // It wrote something, then decided to look more up: that text was a preamble.
    if (text) o.send({ type: "retract" });
    messages.push({
      role: "assistant",
      content: text,
      tool_calls: calls,
      ...(raw !== undefined ? { raw } : {}),
    });
    for (const call of calls) {
      const name = call.function.name;
      if (used >= MAX_LOOKUPS) {
        messages.push({
          role: "tool",
          tool_name: name,
          ...(call.id ? { tool_call_id: call.id } : {}),
          content: "Lookup limit reached for this question. Answer now with the facts you have.",
        });
        continue;
      }
      used++;
      await lookUp(o, name, call.function.arguments, messages, call.id);
    }
    if (used >= MAX_LOOKUPS)
      messages.push({
        role: "user",
        content: "(That's all the lookups for this question. Please answer now from the facts.)",
      });
  }
}

async function lookUp(
  o: AnswerOptions,
  name: string,
  args: unknown,
  messages: ChatMessage[],
  callId?: string,
): Promise<void> {
  o.send({ type: "step", text: stepText(name, args) });
  const from = o.sheet.facts.length;
  const fromCharts = o.sheet.datasets.length;
  const fromSteps = o.sheet.steps.length;
  const out = await runTool(name, args, o.sheet);
  const added = o.sheet.since(from);
  const datasets = o.sheet.datasets.slice(fromCharts);
  const steps = o.sheet.steps.slice(fromSteps);
  if (added.length || datasets.length || steps.length)
    o.send({
      type: "facts-add",
      facts: added,
      ...(datasets.length ? { datasets } : {}),
      ...(steps.length ? { steps } : {}),
    });
  messages.push({
    role: "tool",
    tool_name: name,
    ...(callId ? { tool_call_id: callId } : {}),
    content: out.content,
  });
}

const PLAN_PROMPT = `You plan which lookups to make before answering a question in Strategy Lab, a personal stock research app. Pick up to 4 lookups whose results would let you answer with real numbers. Pick none if the fact sheet already covers the question or it needs no data. Use exact tickers (find_ticker turns a company name into one).

Lookups available:`;

/** For models without tool support: one JSON plan, run it, then answer. */
async function answerWithPlan(o: AnswerOptions): Promise<void> {
  o.send({ type: "step", text: "Planning what to look up" });
  const tools = toolDefinitions()
    .map((t) => `- ${t.function.name}: ${t.function.description}`)
    .join("\n");
  const recent = o.history
    .slice(-4)
    .map((m) => `${m.role}: ${m.content.slice(0, 400)}`)
    .join("\n");
  let lookups: { tool: string; arguments: unknown }[] = [];
  try {
    const raw = await chatJson({
      model: o.model,
      system: `${PLAN_PROMPT}\n${tools}\n\n${o.system.split("FACT SHEET")[1] ? `FACT SHEET${o.system.split("FACT SHEET")[1]}` : ""}`,
      user: `${recent ? `Conversation so far:\n${recent}\n\n` : ""}Question: ${o.question}`,
      schema: planSchema(),
      numCtx: 16384,
      ...(o.signal ? { signal: o.signal } : {}),
    });
    lookups = (JSON.parse(raw) as { lookups?: typeof lookups }).lookups ?? [];
  } catch {
    lookups = [];
  }
  const found: string[] = [];
  const scratch: ChatMessage[] = [];
  for (const l of lookups.slice(0, 4)) {
    await lookUp(o, l.tool, l.arguments, scratch);
    found.push(scratch.at(-1)!.content);
  }
  const extra = found.length ? `\n\nLOOKUP RESULTS:\n${found.join("\n")}` : "";
  for await (const ev of chatRound({
    model: o.model,
    messages: [
      { role: "system", content: o.system + extra },
      ...o.history,
      { role: "user", content: o.question },
    ],
    think: o.think,
    maxTokens: o.maxTokens,
    ...(o.signal ? { signal: o.signal } : {}),
  }))
    if ("text" in ev) o.send({ type: "text", text: ev.text });
}
