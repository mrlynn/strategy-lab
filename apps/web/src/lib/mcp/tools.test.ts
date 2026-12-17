import { describe, expect, it, vi } from "vitest";
import { Sheet } from "../ai/sheet";

vi.mock("server-only", () => ({}));

const { TOOLS } = await import("../ai/tools");
const { appOrigin, callMcpTool, formatLookup, hideAmounts, mcpTools } = await import("./tools");

describe("the MCP toolbox", () => {
  it("offers every Ask AI lookup plus the backtest tools, each with an object schema", () => {
    const tools = mcpTools();
    const names = tools.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of TOOLS) expect(names).toContain(t.name);
    for (const n of ["list_strategies", "run_backtest", "backtest_status"])
      expect(names).toContain(n);
    for (const t of tools) {
      expect(t.inputSchema).toMatchObject({ type: "object" });
      expect(JSON.stringify(t.inputSchema)).not.toContain("$schema");
      expect(t.title).not.toBe(t.name);
      expect(t.description.length).toBeGreaterThan(40);
    }
  });

  it("marks only run_backtest as doing work, and has nothing that trades", () => {
    const tools = mcpTools();
    expect(tools.filter((t) => !t.readOnly).map((t) => t.name)).toEqual(["run_backtest"]);
    for (const t of tools) expect(t.name).not.toMatch(/order|trade_now|buy_now|sell_now|delete/);
  });

  it("doesn't mention Ask AI's buttons outside the app", () => {
    const rule = mcpTools().find((t) => t.name === "test_rule")!;
    expect(rule.description).not.toMatch(/button under the answer/);
    expect(rule.description).toMatch(/run_backtest/);
  });

  it("sends bad inputs back as an error without running", async () => {
    const a = await callMcpTool("stock_overview", { symbol: "not a ticker!" });
    expect(a.isError).toBe(true);
    expect(a.text).toMatch(/inputs for stock_overview/);
    const b = await callMcpTool("run_backtest", { strategyId: "nope" });
    expect(b.isError).toBe(true);
    expect(b.text).toMatch(/inputs for run_backtest.*strategyId/);
    expect((await callMcpTool("place_order", {})).isError).toBe(true);
  });
});

describe("appOrigin", () => {
  it("defaults to the app on this Mac and accepts an override", () => {
    expect(appOrigin({})).toBe("http://localhost:3000");
    expect(appOrigin({ MCP_APP_URL: "http://127.0.0.1:3100/whatever" })).toBe(
      "http://127.0.0.1:3100",
    );
    expect(appOrigin({ MCP_APP_URL: "not a url" })).toBe("http://localhost:3000");
  });
});

describe("hideAmounts", () => {
  it("lets MCP_HIDE_AMOUNTS win over Settings", async () => {
    expect(await hideAmounts({ MCP_HIDE_AMOUNTS: "1" })).toBe(true);
    expect(await hideAmounts({ MCP_HIDE_AMOUNTS: "off" })).toBe(false);
  });
});

describe("formatLookup", () => {
  function holdingsSheet() {
    const sheet = new Sheet();
    sheet.source = "What I own";
    sheet.add("You own NVDA", "60 shares; worth $10,878; 53.5% of the total");
    sheet.chart({
      kind: "donut",
      title: "What you own",
      unit: "money",
      slices: [{ label: "NVDA", value: 10878 }],
    });
    sheet.chart({
      kind: "bars",
      title: "Gains",
      unit: "percent",
      categories: ["NVDA"],
      series: [{ label: "Gain", values: [2.9334567891] }],
    });
    sheet.step({ kind: "link", label: "Open What I own", href: "/holdings" });
    return sheet;
  }
  const content =
    "[F1] You own NVDA: 60 shares; worth $10,878; 53.5% of the total\n[D1] Chart available: What you own. To show it, put [chart D1] on its own line.";

  it("hides amounts, drops money charts and links back to the app", () => {
    const out = formatLookup(content, holdingsSheet(), {
      origin: "http://localhost:3000",
      hideAmounts: true,
    });
    expect(out).toContain(
      "[F1] You own NVDA: (hidden) shares; worth $(hidden); 53.5% of the total",
    );
    expect(out).not.toContain("Chart available");
    expect(out).not.toContain('"donut"');
    expect(out).toContain('"values":[2.9335]');
    expect(out).toContain("- Open What I own: http://localhost:3000/holdings");
  });

  it("keeps amounts and money charts when hiding is off", () => {
    const out = formatLookup(content, holdingsSheet(), {
      origin: "http://localhost:3000",
      hideAmounts: false,
    });
    expect(out).toContain("60 shares; worth $10,878");
    expect(out).toContain('"donut"');
  });
});
