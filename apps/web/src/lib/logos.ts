import "server-only";
import { inflateSync } from "node:zlib";
import { getStockLogo, saveStockLogo, type StockLogoDoc } from "@strategy-lab/db";
import type { Db } from "mongodb";

/**
 * Company logos from the free, open nvstly/icons collection on GitHub
 * (github.com/nvstly/icons, PNGs named by ticker). The first time a ticker is
 * shown its logo is downloaded and stored in MongoDB; after that it's served
 * from there. Logos are the companies' own trademarks, shown only to identify them.
 */
export function logoUrls(symbol: string): string[] {
  const names = [...new Set([symbol, symbol.replace(/\./g, "-"), symbol.replace(/[.-]/g, "")])];
  return names.flatMap((n) => [
    `https://raw.githubusercontent.com/nvstly/icons/main/ticker_icons/${encodeURIComponent(n)}.png`,
    `https://cdn.jsdelivr.net/gh/nvstly/icons@main/ticker_icons/${encodeURIComponent(n)}.png`,
  ]);
}

/** Found logos are re-checked after half a year; "no logo" after two weeks. */
const REFRESH_DAYS = 180;
const RETRY_MISSING_DAYS = 14;
const MAX_BYTES = 1_500_000;

// ---------- Is this logo white? ----------

/**
 * Decodes an 8-bit, non-interlaced PNG into RGBA pixels. Returns null for
 * anything else (the logo is then treated as dark, which suits most).
 */
export function decodePng(
  buf: Uint8Array,
): { width: number; height: number; rgba: Uint8Array } | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47) return null;
  let pos = 8;
  let width = 0;
  let height = 0;
  let depth = 0;
  let color = 0;
  let interlace = 0;
  let palette: Buffer | null = null;
  let trns: Buffer | null = null;
  const idat: Buffer[] = [];
  while (pos + 8 <= b.length) {
    const len = b.readUInt32BE(pos);
    const type = b.toString("latin1", pos + 4, pos + 8);
    const data = b.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      depth = data[8]!;
      color = data[9]!;
      interlace = data[12]!;
    } else if (type === "PLTE") palette = data;
    else if (type === "tRNS") trns = data;
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    pos += 12 + len;
  }
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[color];
  if (depth !== 8 || interlace !== 0 || !channels || !width || !height) return null;
  if (width * height > 4_000_000) return null;
  let raw: Buffer;
  try {
    raw = inflateSync(Buffer.concat(idat));
  } catch {
    return null;
  }
  const stride = width * channels;
  if (raw.length < (stride + 1) * height) return null;
  const px = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1;
    const out = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? px[out + x - channels]! : 0;
      const up = y > 0 ? px[out - stride + x]! : 0;
      const c = x >= channels && y > 0 ? px[out - stride + x - channels]! : 0;
      const v = raw[src + x]!;
      let r: number;
      if (filter === 0) r = v;
      else if (filter === 1) r = v + a;
      else if (filter === 2) r = v + up;
      else if (filter === 3) r = v + ((a + up) >> 1);
      else if (filter === 4) {
        const p = a + up - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - c);
        r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
      } else return null;
      px[out + x] = r & 255;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    let r: number, g: number, bl: number, al: number;
    if (color === 6) [r, g, bl, al] = [px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!, px[i * 4 + 3]!];
    else if (color === 2) [r, g, bl, al] = [px[i * 3]!, px[i * 3 + 1]!, px[i * 3 + 2]!, 255];
    else if (color === 4) [r, g, bl, al] = [px[i * 2]!, px[i * 2]!, px[i * 2]!, px[i * 2 + 1]!];
    else if (color === 0) [r, g, bl, al] = [px[i]!, px[i]!, px[i]!, 255];
    else {
      const k = px[i]!;
      if (!palette || k * 3 + 2 >= palette.length) return null;
      [r, g, bl] = [palette[k * 3]!, palette[k * 3 + 1]!, palette[k * 3 + 2]!];
      al = trns && k < trns.length ? trns[k]! : 255;
    }
    rgba.set([r, g, bl, al], i * 4);
  }
  return { width, height, rgba };
}

/**
 * "light" when the visible part of the logo is nearly all white or pale and
 * the background is see-through: it would vanish on a white tile.
 */
export function logoTone(png: Uint8Array): "light" | "dark" {
  const img = decodePng(png);
  if (!img) return "dark";
  let weight = 0;
  let lum = 0;
  let clear = 0;
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    const a = img.rgba[i * 4 + 3]! / 255;
    if (a < 0.1) clear++;
    if (a < 0.5) continue;
    const [r, g, b] = [img.rgba[i * 4]!, img.rgba[i * 4 + 1]!, img.rgba[i * 4 + 2]!];
    lum += a * ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    weight += a;
  }
  if (!weight || clear / n < 0.05) return "dark";
  return lum / weight > 0.82 ? "light" : "dark";
}

// ---------- Fetch once, then serve from MongoDB ----------

async function download(symbol: string, f: typeof fetch) {
  for (const url of logoUrls(symbol)) {
    try {
      const res = await f(url, { signal: AbortSignal.timeout(8000) });
      if (res.status === 404) continue;
      if (!res.ok) continue;
      const contentType = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
      const data = new Uint8Array(await res.arrayBuffer());
      if (!contentType.startsWith("image/") || data.byteLength < 100 || data.byteLength > MAX_BYTES)
        continue;
      return { data, contentType, sourceUrl: url };
    } catch {
      // Try the next address.
    }
  }
  return null;
}

const inFlight = new Map<string, Promise<StockLogoDoc | null>>();

/**
 * The stored logo for a ticker, downloading it first if it's new or stale.
 * Returns the "none" record when there's no logo, and null for a bad ticker.
 */
export async function logoFor(
  db: Db,
  symbol: string,
  opts: { fetchFn?: typeof fetch; now?: Date } = {},
): Promise<StockLogoDoc | null> {
  const now = opts.now ?? new Date();
  const have = await getStockLogo(db, symbol);
  const id = symbol.trim().toUpperCase();
  if (have) {
    const age = (now.getTime() - have.fetchedAt.getTime()) / 86_400_000;
    if (age < (have.source === "none" ? RETRY_MISSING_DAYS : REFRESH_DAYS)) return have;
  }
  const running = inFlight.get(id);
  if (running) return running;
  const job = (async () => {
    const got = await download(id, opts.fetchFn ?? fetch);
    if (!got) {
      // Couldn't reach the source: keep an older logo rather than forget it.
      if (have?.source === "nvstly") return have;
      return saveStockLogo(db, { symbol: id, source: "none" }, now);
    }
    return saveStockLogo(
      db,
      {
        symbol: id,
        source: "nvstly",
        ...got,
        tone: got.contentType === "image/png" ? logoTone(got.data) : "dark",
      },
      now,
    );
  })().finally(() => inFlight.delete(id));
  inFlight.set(id, job);
  return job;
}

/**
 * The logo on a rounded tile, as a small SVG: white for most logos, near-black
 * for white ones, with a hairline edge. The picture is embedded, so the SVG
 * needs nothing else to show.
 */
export function logoTileSvg(logo: Pick<StockLogoDoc, "data" | "contentType" | "tone">): string {
  const dark = logo.tone === "light";
  const href = `data:${logo.contentType ?? "image/png"};base64,${Buffer.from(logo.data!.buffer).toString("base64")}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">` +
    `<rect x="0.5" y="0.5" width="99" height="99" rx="24" fill="${dark ? "#1C1C1E" : "#FFFFFF"}" ` +
    `stroke="${dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.10)"}"/>` +
    `<image href="${href}" x="16" y="16" width="68" height="68" preserveAspectRatio="xMidYMid meet"/>` +
    `</svg>`
  );
}
