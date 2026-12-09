import { describe, expect, it, vi } from "vitest";
import { Sheet } from "./sheet";

vi.mock("server-only", () => ({}));

const { TOOLS, planSchema, runTool, stepText, toolDefinitions } = await import("./tools");

describe("the toolbox", () => {
  it("describes every tool to Ollama with an object schema", () => {
    const defs = toolDefinitions();
    expect(defs.length).toBe(TOOLS.length);
    expect(new Set(defs.map((d) => d.function.name)).size).toBe(defs.length);
    for (const d of defs) {
      expect(d.type).toBe("function");
      expect(d.function.description.length).toBeGreaterThan(40);
      expect(d.function.parameters).toMatchObject({ type: "object" });
      expect(JSON.stringify(d.function.parameters)).not.toContain("$schema");
    }
  });

  it("gives the test_rule lookup the hunch vocabulary", () => {
    const def = toolDefinitions().find((d) => d.function.name === "test_rule")!;
    const text = JSON.stringify(def.function.parameters);
    for (const k of ["averageCrossesAbove", "droppedPercent", "rsiBelow", "trailingStopPercent"])
      expect(text).toContain(k);
  });

  it("builds a plan schema covering every tool", () => {
    const s = planSchema() as {
      properties: { lookups: { items: { anyOf: { properties: { tool: { const: string } } }[] } } };
    };
    expect(s.properties.lookups.items.anyOf.map((x) => x.properties.tool.const)).toEqual(
      TOOLS.map((t) => t.name),
    );
  });

  it("sends bad inputs back to the model instead of running", async () => {
    const sheet = new Sheet();
    const out = await runTool("stock_overview", { symbol: "not a ticker!" }, sheet);
    expect(out.ok).toBe(false);
    expect(out.content).toMatch(/inputs for stock_overview/);
    expect(sheet.facts).toHaveLength(0);
    expect((await runTool("place_order", {}, sheet)).content).toMatch(/no lookup called/);
  });

  it("writes plain progress steps", () => {
    expect(stepText("stock_overview", { symbol: "nvda" })).toBe("Reading NVDA's prices and setups");
    expect(stepText("compare_stocks", { symbols: ["aapl", "msft"] })).toBe("Comparing AAPL, MSFT");
    expect(stepText("nope", {})).toBe("Trying nope");
  });
});
