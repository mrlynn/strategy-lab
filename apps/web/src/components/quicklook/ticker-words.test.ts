import { describe, expect, it } from "vitest";
import { splitTickers } from "./ticker-words";

describe("splitTickers", () => {
  it("finds tickers in a sentence", () => {
    expect(splitTickers("NVDA rose 3% while SPY fell.")).toEqual([
      { symbol: "NVDA", text: "NVDA" },
      " rose 3% while ",
      { symbol: "SPY", text: "SPY" },
      " fell.",
    ]);
  });
  it("handles $TICKER and class shares", () => {
    expect(splitTickers("Own $AAPL and BRK.B.")).toEqual([
      "Own ",
      { symbol: "AAPL", text: "$AAPL" },
      " and ",
      { symbol: "BRK.B", text: "BRK.B" },
      ".",
    ]);
  });
  it("leaves words and abbreviations alone", () => {
    expect(splitTickers("IT is ON NOW. A CEO said the RSI and MA look fine.")).toEqual([
      "IT is ON NOW. A CEO said the RSI and MA look fine.",
    ]);
    expect(splitTickers("Nvidia (nvda) is up")).toEqual(["Nvidia (nvda) is up"]);
  });
  it("links extra tickers the answer is about", () => {
    expect(splitTickers("ACME vested", new Set(["ACME"]))).toEqual([
      { symbol: "ACME", text: "ACME" },
      " vested",
    ]);
  });
});
