import { describe, expect, it } from "vitest";
import {
  TICKER_MAX_SYMBOLS,
  cleanTicker,
  cleanTickerList,
  defaultTickerSettings,
  normalizeTickerSettings,
} from "./ticker";

describe("ticker settings", () => {
  it("cleans typed tickers", () => {
    expect(cleanTicker(" $aapl ")).toBe("AAPL");
    expect(cleanTicker("brk.b")).toBe("BRK.B");
    expect(cleanTicker("not a ticker")).toBeNull();
    expect(cleanTicker("")).toBeNull();
  });

  it("keeps order, drops junk and duplicates, caps the length", () => {
    expect(cleanTickerList(["qqq", "SPY", "QQQ", "??"])).toEqual(["QQQ", "SPY"]);
    const many = Array.from(
      { length: 60 },
      (_, i) =>
        `A${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + Math.floor(i / 26))}`,
    );
    expect(cleanTickerList(many)).toHaveLength(TICKER_MAX_SYMBOLS);
  });

  it("starts with the market funds, then your own stocks", () => {
    expect(defaultTickerSettings(["ACME", "AAPL", "SPY"])).toEqual({
      enabled: true,
      symbols: ["SPY", "QQQ", "DIA", "ACME", "AAPL"],
      speed: "normal",
      live: true,
      flash: true,
      chart: true,
      menuBar: false,
      menuBarStyle: "scroll",
    });
  });

  it("fills in switches missing from settings saved before live prices", () => {
    expect(normalizeTickerSettings({ enabled: false, symbols: ["spy"], speed: "fast" })).toEqual({
      enabled: false,
      symbols: ["SPY"],
      speed: "fast",
      live: true,
      flash: true,
      chart: true,
      menuBar: false,
      menuBarStyle: "scroll",
    });
  });

  it("keeps the menu bar ticker off unless it was switched on", () => {
    const old = normalizeTickerSettings({ symbols: ["SPY"] });
    expect(old.menuBar).toBe(false);
    expect(old.menuBarStyle).toBe("scroll");
    const on = normalizeTickerSettings({ menuBar: true, menuBarStyle: "cycle" });
    expect(on.menuBar).toBe(true);
    expect(on.menuBarStyle).toBe("cycle");
    expect(normalizeTickerSettings({ menuBarStyle: "sideways" as never }).menuBarStyle).toBe(
      "scroll",
    );
  });
});
