// Renders the menu bar icon (assets/tray-icon.svg) to the PNGs the app loads:
// trayTemplate.png and trayTemplate@2x.png. The "Template" in the name tells
// macOS to recolor them for light and dark menu bars. Run after editing the SVG:
//
//   node apps/desktop/scripts/build-tray-icons.mjs
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const assets = join(resolve(dirname(fileURLToPath(import.meta.url)), ".."), "assets");
const svg = readFileSync(join(assets, "tray-icon.svg"));
// 18 points tall fits the menu bar (22 points) with a little room.
for (const [file, px] of [
  ["trayTemplate.png", 18],
  ["trayTemplate@2x.png", 36],
]) {
  await sharp(svg, { density: 72 * 4 })
    .resize(px, px)
    .png()
    .toFile(join(assets, file));
  console.log(`assets/${file} (${px}×${px})`);
}
