import { describe, expect, it } from "vitest";
import { filterGlossary } from "./glossary-filter";

const S = [
  {
    title: "Basics",
    entries: [
      { key: "bar", term: "Bar", short: "One day of trading", long: "Open, high, low, close." },
      { key: "dd", term: "Max drawdown", short: "Biggest drop", long: "From a high to a low." },
    ],
  },
  {
    title: "Indicators",
    entries: [{ key: "rsi", term: "RSI", short: "Momentum 0 to 100", long: "Drops make it low." }],
  },
];

describe("filterGlossary", () => {
  it("returns everything for an empty search", () => {
    expect(filterGlossary(S, "  ")).toBe(S);
  });
  it("matches words anywhere and drops empty sections", () => {
    const r = filterGlossary(S, "drawdown");
    expect(r.map((s) => s.title)).toEqual(["Basics"]);
    expect(r[0]!.entries.map((e) => e.key)).toEqual(["dd"]);
  });
  it("puts name matches first", () => {
    const r = filterGlossary(S, "drop");
    expect(r[0]!.entries.map((e) => e.key)).toEqual(["dd"]);
    expect(r[1]!.entries.map((e) => e.key)).toEqual(["rsi"]);
  });
});
