import { describe, expect, it } from "vitest";
import { FOOTER_ITEMS, NAV_GROUPS, START_ITEM, activeHref } from "./nav-items";

const ALL = [START_ITEM, ...NAV_GROUPS.flatMap((g) => g.items), ...FOOTER_ITEMS];

describe("activeHref", () => {
  it.each([
    ["/today", "/today"],
    ["/goal", "/goal"],
    ["/market-watch", "/market-watch"],
    ["/market", "/market"],
    ["/pots/abc", "/pots"],
    ["/pots/new", "/pots"],
    ["/holdings", "/holdings"],
    ["/holdings/import", "/holdings"],
    ["/holdings/awards", "/holdings/awards"],
    ["/taxes", "/taxes"],
    ["/taxes/import", "/taxes"],
    ["/stocks/AAPL", "/stocks"],
    ["/stocks/compare", "/stocks"],
    ["/research", "/research"],
    ["/research/check", "/research/check"],
    ["/runs/123", "/runs"],
    ["/grids/abc", "/grids"],
    ["/grids/new", "/grids"],
    ["/strategies/new", "/strategies"],
    ["/start", "/start"],
    ["/settings", "/settings"],
  ])("%s lights up %s", (path, want) => {
    expect(activeHref(path, ALL)).toBe(want);
  });

  it("doesn't match a path that only shares a prefix", () => {
    expect(activeHref("/todayish", ALL)).toBeNull();
    expect(activeHref("/", ALL)).toBeNull();
  });

  it("lists every page once", () => {
    const hrefs = ALL.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
});
