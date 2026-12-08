import { describe, expect, it } from "vitest";
import { noteKey, parseHiddenNotes } from "./page-notes";

describe("page notes", () => {
  it("groups pages of one kind under one key", () => {
    expect(noteKey("/today")).toBe("/today");
    expect(noteKey("/pots")).toBe("/pots");
    expect(noteKey("/pots/abc123")).toBe("/pots/*");
    expect(noteKey("/stocks/AAPL")).toBe("/stocks/*");
  });

  it("reads the cookie safely", () => {
    expect(parseHiddenNotes(undefined)).toEqual([]);
    expect(parseHiddenNotes("not json")).toEqual([]);
    expect(parseHiddenNotes(encodeURIComponent('["/today",3]'))).toEqual(["/today"]);
  });
});
