import type { AskEvent } from "@strategy-lab/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { answerBlocks } from "./answer-blocks";
import { Sheet } from "./sheet";

vi.mock("server-only", () => ({}));

// The toolbox reads MongoDB; here one fake lookup stands in for all of them.
vi.mock("./tools", () => ({
  toolDefinitions: () => [
    {
      type: "function",
      function: { name: "stock_overview", description: "x", parameters: { type: "object" } },
    },
  ],
  planSchema: () => ({ type: "object" }),
  stepText: (name: string, args: { symbol?: string }) => `${name} ${args?.symbol ?? ""}`.trim(),
  runTool: async (_name: string, args: { symbol: string }, sheet: Sheet) => {
    const from = sheet.facts.length;
    sheet.add(`${args.symbol}: last close`, "$100.00");
    const added = sheet.since(from);
    return { ok: true, content: added.map((f) => `[${f.id}] ${f.label}: ${f.value}`).join("\n") };
  },
}));

const { answerWithLookups } = await import("./agent");

/** A fake Ollama: each call to /api/chat gets the next scripted reply. */
function fakeOllama(replies: (string | { status: number; body: string })[]) {
  const bodies: Record<string, unknown>[] = [];
  const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    // The model's context limit lookup: this fake doesn't know it.
    if (url.endsWith("/api/show")) return new Response("{}", { status: 404 });
    bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    const r = replies.shift();
    if (r == null) throw new Error("no more replies");
    if (typeof r !== "string") return new Response(r.body, { status: r.status });
    return new Response(r, { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  return bodies;
}

const line = (o: object) => `${JSON.stringify(o)}\n`;

function collect() {
  const events: AskEvent[] = [];
  return { events, send: (e: AskEvent) => events.push(e) };
}

const base = (sheet: Sheet, send: (e: AskEvent) => void) => ({
  model: "qwen4",
  think: false,
  maxTokens: 500,
  system: "SYSTEM",
  history: [],
  question: "How is NVDA doing?",
  sheet,
  send,
});

afterEach(() => vi.unstubAllGlobals());

describe("answerWithLookups", () => {
  it("runs the lookups the model asks for, then streams the answer", async () => {
    const bodies = fakeOllama([
      line({
        message: {
          content: "",
          tool_calls: [{ function: { name: "stock_overview", arguments: { symbol: "NVDA" } } }],
        },
      }) + line({ done: true }),
      line({ message: { content: "**NVDA closed at $100.00** " } }) +
        line({ message: { content: "[F2]." } }) +
        line({ done: true }),
    ]);
    const sheet = new Sheet([{ id: "F1", label: "Today's date", value: "2026-12-09" }]);
    const { events, send } = collect();
    await answerWithLookups(base(sheet, send));

    expect(events.map((e) => e.type)).toEqual(["step", "facts-add", "text", "text"]);
    expect(events[0]).toEqual({ type: "step", text: "stock_overview NVDA" });
    expect(events[1]).toMatchObject({ type: "facts-add", facts: [{ id: "F2" }] });
    // The second request carries the lookup and its result back to the model.
    const msgs = bodies[1]!.messages as { role: string; tool_name?: string; content: string }[];
    expect(msgs.at(-2)).toMatchObject({ role: "assistant" });
    expect(msgs.at(-1)).toMatchObject({ role: "tool", tool_name: "stock_overview" });
    expect(msgs.at(-1)!.content).toContain("[F2] NVDA: last close: $100.00");
    expect(bodies[0]!.tools).toBeDefined();
  });

  it("throws away a preamble written before a lookup", async () => {
    fakeOllama([
      line({ message: { content: "Let me check." } }) +
        line({
          message: {
            tool_calls: [{ function: { name: "stock_overview", arguments: { symbol: "AAPL" } } }],
          },
        }),
      line({ message: { content: "Done [F1]." } }),
    ]);
    const { events, send } = collect();
    await answerWithLookups(base(new Sheet(), send));
    expect(events.map((e) => e.type)).toEqual(["text", "retract", "step", "facts-add", "text"]);
  });

  it("stops offering tools after the lookup limit", async () => {
    const call = line({
      message: {
        tool_calls: Array.from({ length: 4 }, () => ({
          function: { name: "stock_overview", arguments: { symbol: "SPY" } },
        })),
      },
    });
    const bodies = fakeOllama([call, call, line({ message: { content: "Answer." } })]);
    const { events, send } = collect();
    await answerWithLookups(base(new Sheet(), send));
    expect(events.filter((e) => e.type === "step")).toHaveLength(6);
    expect(bodies[2]!.tools).toBeUndefined();
    expect(events.at(-1)).toEqual({ type: "text", text: "Answer." });
  });

  it("falls back to a JSON plan when the model can't use tools", async () => {
    const bodies = fakeOllama([
      { status: 400, body: '{"error":"registry.ollama.ai/library/gemma3 does not support tools"}' },
      JSON.stringify({
        message: {
          content: JSON.stringify({
            lookups: [{ tool: "stock_overview", arguments: { symbol: "MSFT" } }],
          }),
        },
      }),
      line({ message: { content: "MSFT closed at $100.00 [F1]." } }),
    ]);
    const { events, send } = collect();
    await answerWithLookups(base(new Sheet(), send));
    expect(events.map((e) => e.type)).toEqual(["step", "step", "facts-add", "text"]);
    expect(bodies[1]!.format).toBeDefined();
    const sys = (bodies[2]!.messages as { content: string }[])[0]!.content;
    expect(sys).toContain("LOOKUP RESULTS:\n[F1] MSFT: last close: $100.00");
  });
});

describe("Sheet", () => {
  it("keeps counting from earlier facts and tags sources", () => {
    const s = new Sheet([
      { id: "F1", label: "a", value: "1" },
      { id: "F7", label: "b", value: "2" },
    ]);
    s.source = "Prices";
    s.add("c", "3");
    s.add("skipped", "—");
    expect(s.facts.at(-1)).toEqual({ id: "F8", label: "c", value: "3", source: "Prices" });
    expect(s.since(2)).toHaveLength(1);
  });
});

describe("answerBlocks", () => {
  it("reads paragraphs, bullets and a markdown table", () => {
    const blocks = answerBlocks(
      [
        "**Takeaway** here [F1].",
        "",
        "| Ticker | 1 year |",
        "|---|---:|",
        "| NVDA | +40% [F2] |",
        "| SPY | +12% [F3] |",
        "- one",
        "- two",
      ].join("\n"),
    );
    expect(blocks).toEqual([
      { kind: "p", lines: ["**Takeaway** here [F1]."] },
      {
        kind: "table",
        header: ["Ticker", "1 year"],
        rows: [
          ["NVDA", "+40% [F2]"],
          ["SPY", "+12% [F3]"],
        ],
      },
      { kind: "ul", lines: ["one", "two"] },
    ]);
  });
});
