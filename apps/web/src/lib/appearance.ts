import { ACCENT_COLORS, TEXT_SIZES, type AppearanceSettings } from "@strategy-lab/shared";

const channel = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

/**
 * CSS that swaps the accent color and the base text size. MUI's colors are CSS
 * variables, so overriding them here recolors every button, link and switch.
 * `html.dark` and `html:not(.dark)` outrank MUI's own `.dark` and `:root` rules.
 */
export function appearanceCss(a: AppearanceSettings): string {
  const out: string[] = [];
  const size = TEXT_SIZES[a.textSize].percent;
  if (size !== 100) out.push(`html{font-size:${size}%}`);
  if (a.accent !== "blue") {
    const c = ACCENT_COLORS[a.accent];
    const vars = (main: string, hover: string, light: string) =>
      [
        `--mui-palette-primary-main:${main}`,
        `--mui-palette-primary-mainChannel:${channel(main)}`,
        `--mui-palette-primary-dark:${hover}`,
        `--mui-palette-primary-darkChannel:${channel(hover)}`,
        `--mui-palette-primary-light:${light}`,
        `--mui-palette-primary-lightChannel:${channel(light)}`,
      ].join(";");
    out.push(`html:not(.dark){${vars(c.light, c.lightHover, c.dark)}}`);
    const darkText = c.darkText ? `;--mui-palette-primary-contrastText:${c.darkText}` : "";
    out.push(`html.dark{${vars(c.dark, c.darkHover, c.light)}${darkText}}`);
  }
  return out.join("\n");
}
