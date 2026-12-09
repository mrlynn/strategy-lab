import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { CLOUD_MODELS, type CloudProvider } from "@strategy-lab/shared";
import type { ChatMessage, RoundFn, RoundOptions, ToolCall } from "./ollama";

/**
 * The optional paid model (Claude, through Anthropic's API). Off unless it's
 * turned on in Settings > Ask AI and ANTHROPIC_API_KEY is in .env.local (or
 * `ant auth login` was run). Ask AI keeps its lookups, fact sheet and rules;
 * only where the words come from changes. Each reply's cost is counted so the
 * monthly cap holds.
 */

export type CloudModel = Exclude<CloudProvider, "off">;

export interface CloudCost {
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
}

/** True when an Anthropic credential is configured for the server. */
export function cloudKeyPresent(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

/** Dollars for one reply, from the API's usage numbers and list prices. */
export function replyCost(
  which: CloudModel,
  u: {
    input_tokens: number;
    output_tokens: number;
    cache_creation_input_tokens?: number | null;
    cache_read_input_tokens?: number | null;
  },
): CloudCost {
  const m = CLOUD_MODELS[which];
  const written = u.cache_creation_input_tokens ?? 0;
  const read = u.cache_read_input_tokens ?? 0;
  // Cache writes cost 1.25x the input price and reads 0.1x.
  const input = u.input_tokens + written * 1.25 + read * 0.1;
  return {
    costUsd: (input * m.inputPerM + u.output_tokens * m.outputPerM) / 1_000_000,
    inputTokens: u.input_tokens + written + read,
    outputTokens: u.output_tokens,
  };
}

type Block = Anthropic.Beta.BetaContentBlockParam;

/**
 * The app's chat history (Ollama's shape) as Claude messages: the system text
 * goes on its own, lookups become tool_use / tool_result pairs, and runs of
 * the same role are merged (tool results must share one user message).
 */
export function toClaudeMessages(
  messages: ChatMessage[],
  redact: (s: string) => string = (s) => s,
): { system: string; messages: Anthropic.Beta.BetaMessageParam[] } {
  const system: string[] = [];
  const out: { role: "user" | "assistant"; content: Block[] }[] = [];
  const push = (role: "user" | "assistant", blocks: Block[]) => {
    if (!blocks.length) return;
    const last = out.at(-1);
    if (last?.role === role) last.content.push(...blocks);
    else out.push({ role, content: blocks });
  };
  let n = 0;
  const pending: string[] = []; // tool_use ids waiting for their result, in order
  for (const m of messages) {
    if (m.role === "system") system.push(redact(m.content));
    else if (m.role === "user") push("user", [{ type: "text", text: redact(m.content) || "…" }]);
    else if (m.role === "assistant") {
      if (Array.isArray(m.raw)) {
        push("assistant", m.raw as Block[]);
        for (const b of m.raw as Block[]) if (b.type === "tool_use") pending.push(b.id);
        continue;
      }
      const blocks: Block[] = m.content.trim() ? [{ type: "text", text: redact(m.content) }] : [];
      for (const c of m.tool_calls ?? []) {
        const id = c.id ?? `call_${++n}`;
        pending.push(id);
        blocks.push({ type: "tool_use", id, name: c.function.name, input: c.function.arguments });
      }
      push("assistant", blocks);
    } else {
      const id = m.tool_call_id ?? pending.shift() ?? `call_${++n}`;
      if (m.tool_call_id) pending.splice(pending.indexOf(m.tool_call_id), 1);
      push("user", [{ type: "tool_result", tool_use_id: id, content: redact(m.content) }]);
    }
  }
  return { system: system.join("\n\n"), messages: out };
}

let client: Anthropic | null = null;

/**
 * A RoundFn for Claude: streams the text, then yields the lookups it asked
 * for (with their ids). `onCost` gets each reply's cost. Thinking is adaptive
 * at low effort: quick, and still careful with the numbers.
 */
export function claudeRound(
  which: CloudModel,
  hooks: { onCost: (c: CloudCost) => void; redact?: (s: string) => string },
): RoundFn {
  return async function* (opts: RoundOptions) {
    client ??= new Anthropic();
    const { system, messages } = toClaudeMessages(opts.messages, hooks.redact);
    const stream = client.beta.messages.stream(
      {
        model: CLOUD_MODELS[which].id,
        // Thinking comes out of the same budget as the answer.
        max_tokens: Math.max(4000, (opts.maxTokens ?? 1200) * 3),
        system,
        messages,
        thinking: { type: "adaptive" },
        output_config: { effort: "low" },
        cache_control: { type: "ephemeral" },
        ...(opts.tools?.length
          ? {
              tools: opts.tools.map((t) => ({
                name: t.function.name,
                description: t.function.description,
                input_schema: t.function.parameters as Anthropic.Beta.BetaTool.InputSchema,
              })),
            }
          : {}),
        // Sonnet can hand a declined request to another model instead of stopping.
        ...(which === "sonnet"
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }
          : {}),
      },
      opts.signal ? { signal: opts.signal } : undefined,
    );
    for await (const ev of stream)
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta")
        yield { text: ev.delta.text };
    const msg = await stream.finalMessage();
    hooks.onCost(replyCost(which, msg.usage));
    if (msg.stop_reason === "refusal") {
      yield { text: "\n\n_The cloud model declined to answer this one. Try asking another way._" };
      return;
    }
    const calls: ToolCall[] = msg.content
      .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use")
      .map((b) => ({
        id: b.id,
        function: { name: b.name, arguments: (b.input ?? {}) as Record<string, unknown> },
      }));
    // A lookup cut off by the length limit can't be trusted: answer with what's there.
    if (calls.length && msg.stop_reason !== "max_tokens") yield { calls, raw: msg.content };
  };
}

/** Cloud badge text: "Claude Haiku 5.5 (cloud)". */
export const cloudLabel = (which: CloudModel) => `${CLOUD_MODELS[which].label} (cloud)`;
