// Rebuild the distributable Mac icon package from the editable SVG master.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const desktopDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sizes = [16, 32, 64, 128, 256, 512, 1024];

export async function buildIcons() {
  if (process.platform !== "darwin") {
    throw new Error("The Mac icon package requires macOS (iconutil and ditto).");
  }

  const root = join(desktopDir, "build", "Strategy-Lab-Mac-Icons");
  const iconset = join(root, "StrategyLab.iconset");
  const catalog = join(root, "AppIcon.appiconset");
  for (const dir of [
    root,
    iconset,
    catalog,
    join(root, "png"),
    join(root, "source"),
    join(root, "brand"),
  ]) {
    mkdirSync(dir, { recursive: true });
  }

  const source = readFileSync(join(desktopDir, "assets", "icon.svg"), "utf8");
  writeFileSync(join(root, "source", "strategy-lab-icon.svg"), source);
  copyFileSync(join(desktopDir, "assets", "ICON-GUIDE.md"), join(root, "README.md"));

  // Rasterize directly at each target size. No Quick Look cache, white matte,
  // screenshot cropping, or repeated bitmap resampling enters the app icon.
  for (const size of sizes) {
    await sharp(Buffer.from(source), { density: 288 })
      .resize(size, size)
      .toColourspace("srgb")
      .png()
      .toFile(join(root, "png", `strategy-lab-${size}.png`));
  }
  copyFileSync(join(root, "png", "strategy-lab-1024.png"), join(root, "StrategyLab-1024.png"));

  // Apple's five logical sizes, each at 1x and 2x (ten named representations).
  const images = [];
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      const filename = `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`;
      const png = join(root, "png", `strategy-lab-${size * scale}.png`);
      copyFileSync(png, join(iconset, filename));
      copyFileSync(png, join(catalog, filename));
      images.push({ filename, idiom: "mac", scale: `${scale}x`, size: `${size}x${size}` });
    }
  }
  writeFileSync(
    join(catalog, "Contents.json"),
    JSON.stringify({ images, info: { author: "xcode", version: 1 } }, null, 2) + "\n",
  );

  // Matching transparent marks for use away from the Mac application tile.
  const mark = source
    .replace(/\s*<rect id="tile"[^>]*\/>/, "")
    .replace('viewBox="0 0 1024 1024"', 'viewBox="192 176 640 640"')
    .replace('stroke="#8BD5BA"', 'stroke="#343369"')
    .replace(
      "A mint laboratory flask containing a rising and falling market chart and an apricot discovery bubble, on an indigo rounded square.",
      "A laboratory flask containing a market chart and a discovery bubble.",
    );
  const variants = {
    color: mark,
    monochrome: mark.replaceAll("#F2B18F", "#343369"),
    reversed: mark.replaceAll("#343369", "#FFFFFF").replaceAll("#F2B18F", "#FFFFFF"),
  };
  // Keep the financial chart mint in the full-color standalone mark.
  variants.color = mark.replace('stroke-width="34"', 'stroke-width="34" stroke="#8BD5BA"');
  for (const [name, svg] of Object.entries(variants)) {
    writeFileSync(join(root, "brand", `strategy-lab-mark-${name}.svg`), svg);
    await sharp(Buffer.from(svg), { density: 144 })
      .resize(1024, 1024)
      .png()
      .toFile(join(root, "brand", `strategy-lab-mark-${name}.png`));
  }

  const icns = join(root, "StrategyLab.icns");
  execFileSync("/usr/bin/iconutil", ["-c", "icns", iconset, "-o", icns], { stdio: "inherit" });

  // A portable sheet showing the real exports, including actual small sizes.
  const png = (size) =>
    readFileSync(join(root, "png", `strategy-lab-${size}.png`)).toString("base64");
  const preview = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="900" viewBox="0 0 1400 900">
    <rect width="1400" height="900" fill="#F9F6F1"/>
    <g font-family="Helvetica, Arial, sans-serif" fill="#343369">
      <text x="64" y="80" font-size="24">STRATEGY LAB / MAC ICON</text>
      <text x="64" y="137" font-size="42" font-weight="bold">Chart in a Flask</text>
      <text x="64" y="176" font-size="22">Learn markets. Test ideas.</text>
      <image href="data:image/png;base64,${png(512)}" x="24" y="215" width="512" height="512"/>
      <rect x="584" y="220" width="752" height="350" rx="24" fill="#20212A"/>
      <image href="data:image/png;base64,${png(256)}" x="612" y="258" width="256" height="256"/>
      <image href="data:image/png;base64,${png(128)}" x="898" y="322" width="128" height="128"/>
      <image href="data:image/png;base64,${png(64)}" x="1074" y="354" width="64" height="64"/>
      <image href="data:image/png;base64,${png(32)}" x="1186" y="370" width="32" height="32"/>
      <image href="data:image/png;base64,${png(16)}" x="1270" y="378" width="16" height="16"/>
      <g font-size="18" fill="#FFFFFF" text-anchor="middle">
        <text x="740" y="540">256</text><text x="962" y="540">128</text>
        <text x="1106" y="540">64</text><text x="1202" y="540">32</text><text x="1278" y="540">16 px</text>
      </g>
      <text x="608" y="637" font-size="22">One identity. Every size.</text>
      <g font-size="18"><text x="608" y="674">SVG master · PNG · ICNS · iconset · asset catalog</text></g>
      <g font-size="18">
        <circle cx="638" cy="741" r="22" fill="#343369"/><text x="677" y="747">#343369</text>
        <circle cx="872" cy="741" r="22" fill="#8BD5BA"/><text x="911" y="747">#8BD5BA</text>
        <circle cx="1106" cy="741" r="22" fill="#F2B18F"/><text x="1145" y="747">#F2B18F</text>
      </g>
      <text x="64" y="832" font-size="18">Transparent margins · Flat color · Standard and Retina sizes · No wordmark inside the icon</text>
    </g>
  </svg>`;
  await sharp(Buffer.from(preview)).png().toFile(join(root, "Preview.png"));

  const manifest = {
    name: "Strategy Lab — Chart in a Flask",
    version: 1,
    source: "source/strategy-lab-icon.svg",
    sourceSha256: createHash("sha256").update(source).digest("hex"),
    colorSpace: "sRGB",
    palette: { indigo: "#343369", mint: "#8BD5BA", apricot: "#F2B18F" },
    canvas: { width: 1024, height: 1024, tile: { x: 100, y: 100, size: 824, radius: 185 } },
    pngSizes: sizes,
    macRepresentations: images,
  };
  writeFileSync(join(root, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  const archive = join(desktopDir, "build", "Strategy-Lab-Mac-Icons.zip");
  execFileSync("/usr/bin/ditto", [
    "-c",
    "-k",
    "--norsrc",
    "--noextattr",
    "--keepParent",
    root,
    archive,
  ]);
  return { root, icns, archive };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { root, archive } = await buildIcons();
  console.log(`Icon package: ${root}\nDownload: ${archive}`);
}
