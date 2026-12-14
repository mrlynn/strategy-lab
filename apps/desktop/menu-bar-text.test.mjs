import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const text = createRequire(import.meta.url)("./menu-bar-text.cjs");

const q = (symbol, price, changePct, extra = {}) => ({
  symbol,
  day: "2026-12-11",
  price,
  changePct,
  ext: null,
  ...extra,
});

describe("menu bar ticker text", () => {
  it("writes a stock the way the strip does", () => {
    expect(text.stockText(q("SPY", 602.154, 0.0042))).toBe("SPY 602.15 ▲0.42%");
    expect(text.stockText(q("QQQ", 1234.5, -0.013))).toBe("QQQ 1,234.50 ▼1.30%");
    expect(text.stockText(q("DIA", 440, 0))).toBe("DIA 440.00 0.00%");
    expect(text.stockText(q("PENNY", 0.4321, null))).toBe("PENNY 0.4321");
  });

  it("slides a fixed-width window along the tape and wraps around", () => {
    const tape = text.tapeText([q("SPY", 600, 0.01), q("QQQ", 500, -0.02)]);
    expect(tape).toBe("SPY 600.00 ▲1.00%   QQQ 500.00 ▼2.00%   ");
    const first = text.scrollFrame(tape, 0, 10);
    expect(first).toBe("SPY 600.00");
    expect(text.scrollFrame(tape, 1, 10)).toBe("PY 600.00 ");
    // Every frame is the same width, counting ▲ as one character.
    const len = Array.from(tape).length;
    for (let i = 0; i < len * 2; i++)
      expect(Array.from(text.scrollFrame(tape, i, 10))).toHaveLength(10);
    expect(text.scrollFrame(tape, len, 10)).toBe(first);
  });

  it("holds a short tape still", () => {
    expect(text.scrollFrame("SPY 600.00 ▲1.00%   ", 7, 26)).toBe("SPY 600.00 ▲1.00%");
    expect(text.scrollFrame("", 3)).toBe("");
  });

  it("shows one stock at a time, padded so the menu bar doesn't jump", () => {
    const list = [q("SPY", 600, 0.01), q("NVDA", 1450.25, -0.0213)];
    expect(text.cycleFrame(list, 0)).toBe("SPY 600.00 ▲1.00%   ");
    expect(text.cycleFrame(list, 1)).toBe("NVDA 1,450.25 ▼2.13%");
    expect(text.cycleFrame(list, 2)).toBe(text.cycleFrame(list, 0));
  });

  it("keeps a live price unless it's from an older day than the stored close", () => {
    const close = q("SPY", 600, 0.01, { day: "2026-12-11" });
    expect(text.pickQuote(close, q("SPY", 601, 0.02, { day: "2026-12-11" })).price).toBe(601);
    expect(text.pickQuote(close, q("SPY", 590, 0.0, { day: "2026-12-10" })).price).toBe(600);
    expect(text.pickQuote(close, q("SPY", null, null)).price).toBe(600);
  });

  it("keeps the saved order and skips stocks with no price", () => {
    const map = new Map([
      ["QQQ", q("QQQ", 500, 0)],
      ["SPY", q("SPY", 600, 0)],
      ["NEW", q("NEW", null, null)],
    ]);
    expect(text.orderedQuotes(["SPY", "NEW", "QQQ", "GONE"], map).map((x) => x.symbol)).toEqual([
      "SPY",
      "QQQ",
    ]);
  });

  it("fits the tray tooltip into Windows' limit", () => {
    const many = Array.from({ length: 20 }, (_, i) => q(`S${i}`, 100 + i, 0.01));
    const tip = text.tooltipText(many);
    expect(tip.length).toBeLessThanOrEqual(122);
    expect(tip.endsWith("…")).toBe(true);
    expect(text.tooltipText([])).toBe("Strategy Lab");
  });

  it("explains the prices in the menu", () => {
    expect(text.menuLine(q("SPY", 600, 0.01, { ext: { kind: "after", price: 603.1 } }))).toBe(
      "SPY   600.00   ▲1.00%   after hours 603.10",
    );
    expect(text.statusLine(null, false)).toBe("Last closing prices");
    expect(text.statusLine({ phase: "open", mode: "live" }, true)).toBe(
      "Market open · prices live",
    );
    expect(text.statusLine({ phase: "closed", mode: "close" }, true)).toBe(
      "Market closed · last closing prices",
    );
  });

  it("moves faster at faster speeds", () => {
    expect(text.scrollStepMs("slow")).toBeGreaterThan(text.scrollStepMs("normal"));
    expect(text.scrollStepMs("normal")).toBeGreaterThan(text.scrollStepMs("fast"));
  });
});
