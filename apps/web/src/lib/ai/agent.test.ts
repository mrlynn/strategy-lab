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

describe("quick take and thinking", () => {
  it("lets a small model look up and write a draft, then hands its lookups to the main model", async () => {
    const bodies = fakeOllama([
      // Quick model: asks for a lookup.
      line({
        message: {
          tool_calls: [{ function: { name: "stock_overview", arguments: { symbol: "NVDA" } } }],
        },
      }),
      // Quick model: writes its draft.
      line({ message: { content: "NVDA closed at $100.00 [F1]." } }),
      // Main model: thinks, then answers straight away with the facts it was handed.
      line({ message: { thinking: "The close is in F1." } }) +
        line({ message: { content: "**Full answer** [F1]." } }),
    ]);
    const { events, send } = collect();
    await answerWithLookups({
      ...base(new Sheet(), send),
      quickModel: "qwen3:8b",
      coldStart: true,
    });
    expect(events.map((e) => e.type)).toEqual([
      "phase",
      "step",
      "facts-add",
      "draft",
      "phase",
      "thinking",
      "text",
    ]);
    expect(events[0]).toEqual({ type: "phase", phase: "quick", model: "qwen3:8b" });
    expect(events[4]).toEqual({ type: "phase", phase: "loading", model: "qwen4" });
    expect(bodies[0]!.model).toBe("qwen3:8b");
    expect(bodies[2]!.model).toBe("qwen4");
    const main = bodies[2]!.messages as { role: string; content: string }[];
    expect(main.at(-1)).toMatchObject({ role: "tool" });
    expect(main[0]!.content).not.toContain("QUICK TAKE");
  });

  it("still answers when the quick model fails", async () => {
    fakeOllama([{ status: 500, body: "boom" }, line({ message: { content: "Answer." } })]);
    const { events, send } = collect();
    await answerWithLookups({ ...base(new Sheet(), send), quickModel: "qwen3:8b" });
    expect(events.at(-1)).toEqual({ type: "text", text: "Answer." });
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

describe("pickQuickModel", async () => {
  const { pickQuickModel } = await import("./ollama");
  const GB = 1024 ** 3;
  const sizes = { "qwen4:latest": 36 * GB, "qwen3:8b": 5 * GB, "gemma3:4b": 3 * GB };
  const installed = Object.keys(sizes);
  it("picks a small model next to a big one", () => {
    expect(pickQuickModel("qwen4:latest", installed, sizes, null)).toBe("qwen3:8b");
  });
  it("skips it when the main model is already small", () => {
    expect(pickQuickModel("qwen3:8b", installed, sizes, null)).toBeNull();
  });
  it("uses the one chosen in Settings, if installed", () => {
    expect(pickQuickModel("qwen4:latest", installed, sizes, "gemma3:4b")).toBe("gemma3:4b");
    expect(pickQuickModel("qwen4:latest", installed, sizes, "phi4")).toBeNull();
  });
});

it("sends image bytes to the main local model and skips the text-only quick pass", async () => {
  const bodies = fakeOllama([line({ message: { content: "An image reading." }, done: true })]);
  const { events, send } = collect();
  await answerWithLookups({
    ...base(new Sheet(), send),
    model: "vision",
    quickModel: "quick-text-only",
    question: "What is on this chart?",
    images: ["aW1hZ2U="],
  });
  expect(bodies).toHaveLength(1);
  expect(bodies[0]!.model).toBe("vision");
  expect(bodies[0]!.messages).toContainEqual({
    role: "user",
    content: "What is on this chart?",
    images: ["aW1hZ2U="],
  });
  expect(events.some((e) => e.type === "phase" && e.phase === "quick")).toBe(false);
});
