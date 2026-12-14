import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getRun, getStrategy, getStrategyVersion, isObjectId, runNumber } from "@strategy-lab/db";
import { ImageResponse } from "next/og";
import {
  CARD_H,
  CARD_W,
  ResultCardArt,
  SEAL_PX,
  SealArt,
  sealColors,
} from "@/components/run/ResultCardArt";
import { getDb } from "@/lib/db";
import { resultCardData, runReport } from "@/lib/run-report";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Font files ship with the app (@fontsource), so the image renders offline. */
const FONT_FILES = [
  { name: "Geist", pkg: "geist", file: "geist-latin-400-normal.woff", weight: 400 },
  { name: "Geist", pkg: "geist", file: "geist-latin-600-normal.woff", weight: 600 },
  { name: "Geist", pkg: "geist", file: "geist-latin-700-normal.woff", weight: 700 },
  { name: "Geist Mono", pkg: "geist-mono", file: "geist-mono-latin-400-normal.woff", weight: 400 },
  { name: "Geist Mono", pkg: "geist-mono", file: "geist-mono-latin-500-normal.woff", weight: 500 },
  { name: "Geist Mono", pkg: "geist-mono", file: "geist-mono-latin-600-normal.woff", weight: 600 },
] as const;

type Font = { name: string; data: ArrayBuffer; weight: 400 | 500 | 600 | 700; style: "normal" };
let fonts: Promise<Font[]> | null = null;

async function readFont(pkg: string, file: string): Promise<ArrayBuffer> {
  // node_modules is hoisted to the repo root in this workspace; try the app's own first.
  const roots = [process.cwd(), join(process.cwd(), ".."), join(process.cwd(), "../..")];
  for (const root of roots) {
    try {
      const buf = await readFile(join(root, "node_modules/@fontsource", pkg, "files", file));
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
    } catch {
      /* try the next root */
    }
  }
  throw new Error(`Font file not found: @fontsource/${pkg}/files/${file}`);
}

function loadFonts(): Promise<Font[]> {
  fonts ??= Promise.all(
    FONT_FILES.map(async (f) => ({
      name: f.name,
      data: await readFont(f.pkg, f.file),
      weight: f.weight,
      style: "normal" as const,
    })),
  ).catch((e) => {
    fonts = null;
    throw e;
  });
  return fonts;
}

/**
 * GET /runs/:id/image?theme=light|dark — the backtest result as a branded
 * 1200 × 630 PNG to save or paste anywhere. Add ?download=1 to get it as a file.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isObjectId(id)) return new Response("Not found", { status: 404 });
  const db = getDb();
  const run = await getRun(db, id);
  if (!run || run.status !== "complete") return new Response("Not found", { status: 404 });
  const [strategy, version, number] = await Promise.all([
    getStrategy(db, run.strategyId),
    getStrategyVersion(db, run.strategyVersionId),
    runNumber(db, run._id),
  ]);
  const url = new URL(req.url);
  const dark = url.searchParams.get("theme") === "dark";
  const report = runReport(run, number, strategy, version);
  const data = resultCardData(run, report, dark);
  const loaded = await loadFonts();
  if (data.sealed) {
    const seal = new ImageResponse(
      <SealArt label={data.runLabel} size={SEAL_PX} {...sealColors(dark)} />,
      { width: SEAL_PX, height: SEAL_PX, fonts: loaded },
    );
    const png = Buffer.from(await seal.arrayBuffer()).toString("base64");
    data.sealSrc = `data:image/png;base64,${png}`;
  }
  const res = new ImageResponse(<ResultCardArt {...data} />, {
    width: CARD_W,
    height: CARD_H,
    fonts: loaded,
  });
  const headers = new Headers(res.headers);
  headers.set("Cache-Control", "private, max-age=300");
  if (url.searchParams.get("download")) {
    const slug = report.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48);
    headers.set(
      "Content-Disposition",
      `attachment; filename="strategy-lab-run-${number}-${slug || "result"}${dark ? "-dark" : ""}.png"`,
    );
  }
  return new Response(res.body, { status: res.status, headers });
}
