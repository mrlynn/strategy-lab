import { describe, expect, it } from "vitest";
import { stockLinkSymbol, stockPath } from "./stock-links";

const O = "http://localhost:3000";

describe("stockLinkSymbol", () => {
  it("reads the ticker from a stock page link", () => {
    expect(stockLinkSymbol(`${O}/stocks/NVDA`, O)).toBe("NVDA");
    expect(stockLinkSymbol(`${O}/stocks/nvda`, O)).toBe("NVDA");
    expect(stockLinkSymbol(`${O}/stocks/BRK.B#news`, O)).toBe("BRK.B");
    expect(stockLinkSymbol("/stocks/AAPL?x=1", O)).toBe("AAPL");
  });
  it("ignores other pages and other sites", () => {
    expect(stockLinkSymbol(`${O}/stocks`, O)).toBeNull();
    expect(stockLinkSymbol(`${O}/stocks/compare`, O)).toBeNull();
    expect(stockLinkSymbol(`${O}/stocks/compare?symbols=A,B`, O)).toBeNull();
    expect(stockLinkSymbol(`${O}/research/check?symbol=NVDA`, O)).toBeNull();
    expect(stockLinkSymbol("https://example.com/stocks/NVDA", O)).toBeNull();
    expect(stockLinkSymbol(`${O}/stocks/NVDA/extra`, O)).toBeNull();
  });
  it("builds the page path", () => {
    expect(stockPath("brk.b")).toBe("/stocks/BRK.B");
  });
});
