import { describe, expect, it } from "vitest";
import { DEFAULTS, filtersHref, hasFilters, parseFilters, periodStart } from "./politician-filters";

describe("politician filters in the URL", () => {
  it("reads defaults from an empty URL and ignores junk", () => {
    expect(parseFilters({})).toEqual(DEFAULTS);
    const f = parseFilters({
      side: "short",
      party: "x",
      period: "5y",
      min: "7",
      sort: "drop table",
      page: "-2",
    });
    expect(f).toEqual(DEFAULTS);
  });

  it("round-trips filters, leaving defaults out of the URL", () => {
    const f = parseFilters({
      q: "nvda",
      side: "buy",
      party: "r",
      chamber: "senate",
      min: "50001",
      page: "3",
    });
    expect(f).toMatchObject({
      q: "nvda",
      side: "buy",
      party: "R",
      chamber: "senate",
      min: 50_001,
      page: 3,
    });
    expect(hasFilters(f)).toBe(true);
    const href = filtersHref("/politicians", f, { page: 3 });
    expect(href).toBe("/politicians?q=nvda&side=buy&chamber=senate&party=R&min=50001&page=3");
    expect(parseFilters(Object.fromEntries(new URL(href, "http://x").searchParams))).toEqual(f);
  });

  it("goes back to page 1 when a filter changes, and resets sorting when switching view", () => {
    const f = parseFilters({ page: "4", sort: "amount", dir: "asc" });
    expect(filtersHref("/p", f, { side: "sell" })).toBe("/p?side=sell&sort=amount&dir=asc");
    expect(filtersHref("/p", f, { view: "people" })).toBe("/p?view=people");
  });

  it("works out the start of a period", () => {
    expect(periodStart("30d", "2026-12-08")).toBe("2026-11-08");
    expect(periodStart("all", "2026-12-08")).toBeUndefined();
  });
});

describe("shortAmount", () => {
  it("shortens reported ranges", async () => {
    const { shortAmount } = await import("./politician-filters");
    expect(shortAmount(1_001, 15_000)).toBe("$1K–$15K");
    expect(shortAmount(1_000_001, 5_000_000)).toBe("$1M–$5M");
    expect(shortAmount(250_001, 500_000)).toBe("$250K–$500K");
    expect(shortAmount(50_000_001, null)).toBe("Over $50M");
    expect(shortAmount(15, 15)).toBe("$15");
  });
});
