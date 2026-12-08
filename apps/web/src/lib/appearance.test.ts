import { DEFAULT_SETTINGS } from "@strategy-lab/shared";
import { describe, expect, it } from "vitest";
import { appearanceCss } from "./appearance";

describe("appearanceCss", () => {
  it("adds nothing for the defaults", () => {
    expect(appearanceCss(DEFAULT_SETTINGS.appearance)).toBe("");
  });

  it("scales the root font for larger text", () => {
    expect(appearanceCss({ ...DEFAULT_SETTINGS.appearance, textSize: "larger" })).toBe(
      "html{font-size:118.75%}",
    );
  });

  it("swaps the accent in both modes, with channels for tints", () => {
    const css = appearanceCss({ ...DEFAULT_SETTINGS.appearance, accent: "green" });
    expect(css).toContain("html:not(.dark){--mui-palette-primary-main:#248A3D");
    expect(css).toContain("--mui-palette-primary-mainChannel:36 138 61");
    expect(css).toContain("html.dark{--mui-palette-primary-main:#30D158");
    expect(css).toContain("html.dark{--mui-palette-primary-main:#30D158");
  });

  it("uses dark text on a light accent in dark mode", () => {
    const css = appearanceCss({ ...DEFAULT_SETTINGS.appearance, accent: "graphite" });
    expect(css).toMatch(/html\.dark\{[^}]*--mui-palette-primary-contrastText:#1C1C1E/);
  });
});
