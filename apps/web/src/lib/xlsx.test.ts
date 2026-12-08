import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parsePortfolioCsv } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { xlsxToCsv } from "./xlsx";

// Made up with openpyxl in E*TRADE's stock plan layout; not a real account.
const file = readFileSync(join(__dirname, "fixtures/stock-plan-fake.xlsx"));
const buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);

describe("xlsxToCsv", () => {
  it("turns every tab into CSV text, quoting commas and decoding &", async () => {
    const sheets = await xlsxToCsv(buf);
    expect(sheets.map((s) => s.name)).toEqual(["Summary", "Restricted Stock"]);
    expect(sheets[0]!.csv).toContain("tests & demos");
    expect(sheets[1]!.csv).toContain('"Federal, state & local"');
  });
  it("feeds the stock plan parser", async () => {
    const sheets = await xlsxToCsv(buf);
    const p = parsePortfolioCsv(sheets[1]!.csv);
    expect(p.error).toBeUndefined();
    const pos = p.accounts[0]!.positions[0]!;
    expect(pos).toMatchObject({ symbol: "ACME", shares: 40 });
    expect(pos.costPerShare).toBeCloseTo((25 * 250 + 15 * 310) / 40, 6);
    expect(parsePortfolioCsv(sheets[0]!.csv).error).toBeDefined();
  });
  it("rejects something that isn't a workbook", async () => {
    await expect(xlsxToCsv(new TextEncoder().encode("hello").buffer)).rejects.toThrow();
  });
});
