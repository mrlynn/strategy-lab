import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { toClaudeMessages, replyCost } = await import("./claude");
const { cloudRedactor } = await import("./privacy");
const { answerContext, suggestedModel } = await import("./ollama");

describe("toClaudeMessages", () => {
  it("pairs lookups with their results and merges same-role turns", () => {
    const { system, messages } = toClaudeMessages([
      { role: "system", content: "You are an advisor." },
      { role: "user", content: "How is NVDA doing?" },
      {
        role: "assistant",
        content: "",
        tool_calls: [
          { id: "toolu_1", function: { name: "stock_overview", arguments: { symbol: "NVDA" } } },
          { id: "toolu_2", function: { name: "big_drops", arguments: { symbol: "NVDA" } } },
        ],
      },
      { role: "tool", tool_name: "stock_overview", tool_call_id: "toolu_1", content: "[F5] x" },
      { role: "tool", tool_name: "big_drops", tool_call_id: "toolu_2", content: "[F6] y" },
      { role: "user", content: "(That's all the lookups.)" },
    ]);
    expect(system).toBe("You are an advisor.");
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    const results = messages[2]!.content as { type: string; tool_use_id?: string }[];
    expect(results.map((b) => b.type)).toEqual(["tool_result", "tool_result", "text"]);
    expect(results[1]!.tool_use_id).toBe("toolu_2");
  });

  it("makes up ids for calls from a model that doesn't number them", () => {
    const { messages } = toClaudeMessages([
      { role: "user", content: "q" },
      {
        role: "assistant",
        content: "",
        tool_calls: [{ function: { name: "market_today", arguments: {} } }],
      },
      { role: "tool", tool_name: "market_today", content: "r" },
    ]);
    const use = (messages[1]!.content as { id: string }[])[0]!;
    const result = (messages[2]!.content as { tool_use_id: string }[])[0]!;
    expect(result.tool_use_id).toBe(use.id);
  });

  it("sends a cloud reply back exactly as it came", () => {
    const raw = [
      { type: "thinking", thinking: "", signature: "sig" },
      { type: "tool_use", id: "toolu_9", name: "my_holdings", input: {} },
    ];
    const { messages } = toClaudeMessages([
      { role: "user", content: "q" },
      { role: "assistant", content: "", raw, tool_calls: [] },
      { role: "tool", tool_name: "my_holdings", content: "r" },
    ]);
    expect(messages[1]!.content).toBe(raw);
    expect((messages[2]!.content as { tool_use_id: string }[])[0]!.tool_use_id).toBe("toolu_9");
  });
});

describe("replyCost", () => {
  it("prices input, output and the prompt cache", () => {
    const c = replyCost("haiku", {
      input_tokens: 1_000_000,
      output_tokens: 1_000_000,
      cache_read_input_tokens: 1_000_000,
      cache_creation_input_tokens: 0,
    });
    // $0.10 input + $0.01 cached input + $0.50 output
    expect(c.costUsd).toBeCloseTo(0.61);
    expect(c.inputTokens).toBe(2_000_000);
    expect(replyCost("sonnet", { input_tokens: 10_000, output_tokens: 1_000 }).costUsd).toBeCloseTo(
      0.03,
    );
  });
});

describe("cloudRedactor", () => {
  const facts = [
    { id: "F1", label: "NVDA price", value: "$140.20", source: "Prices" },
    {
      id: "F2",
      label: "NVDA: you own",
      value: "120 shares worth $16,824 (77.0%)",
      source: "What I own",
    },
  ];
  it("hides amounts of what you own but keeps prices and percentages", () => {
    const r = cloudRedactor(() => facts, true);
    const out = r("[F1] NVDA price: $140.20\n[F2] NVDA: you own: 120 shares worth $16,824 (77.0%)");
    expect(out).toContain("$140.20");
    expect(out).toContain("(hidden) shares worth $(hidden) (77.0%)");
    expect(r("Earlier I said your NVDA is worth $16,824 at $140.20.")).toBe(
      "Earlier I said your NVDA is worth $(hidden) at $140.20.",
    );
  });
  it("always hides account-number-like digits", () => {
    expect(cloudRedactor(() => [], false)("Account 12345678 at E*TRADE")).toBe(
      "Account (hidden) at E*TRADE",
    );
    expect(cloudRedactor(() => facts, false)("[F2] x: $16,824")).toBe("[F2] x: $16,824");
  });
});

describe("local model sizing", () => {
  it("suggests a model that fits the Mac", () => {
    expect(suggestedModel(64).name).toBe("qwen4");
    expect(suggestedModel(32).name).toBe("gemma4:26b");
    expect(suggestedModel(16).name).toBe("gemma4:12b");
    expect(suggestedModel(8).name).toBe("gemma4:e4b");
  });
  it("uses a smaller context on small Macs unless AI_CONTEXT says otherwise", () => {
    expect(answerContext(64)).toBe(32768);
    expect(answerContext(16)).toBe(16384);
    vi.stubEnv("AI_CONTEXT", "8192");
    expect(answerContext(64)).toBe(8192);
    vi.unstubAllEnvs();
  });
});
