import { cleanLogoSymbol } from "@strategy-lab/db";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { logoFor, logoTileSvg } from "@/lib/logos";

export const dynamic = "force-dynamic";

/**
 * GET /api/logos/NVDA: the company's logo on a rounded tile (SVG). Downloaded
 * once, then served from MongoDB. 404 when there's no logo: the page then
 * shows a letter badge instead.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ symbol: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse(null, { status: 401 });
  const symbol = cleanLogoSymbol(decodeURIComponent((await ctx.params).symbol));
  if (!symbol) return new NextResponse(null, { status: 404 });
  const logo = await logoFor(getDb(), symbol);
  if (!logo?.data)
    return new NextResponse(null, {
      status: 404,
      // Ask again tomorrow, not on every page.
      headers: { "Cache-Control": "private, max-age=86400" },
    });
  const etag = `"${symbol}-${logo.fetchedAt.getTime()}"`;
  const headers = {
    "Content-Type": "image/svg+xml",
    "Cache-Control": "private, max-age=604800, stale-while-revalidate=86400",
    "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
    ETag: etag,
  };
  if (req.headers.get("if-none-match") === etag)
    return new NextResponse(null, { status: 304, headers });
  return new NextResponse(logoTileSvg(logo), { headers });
}
