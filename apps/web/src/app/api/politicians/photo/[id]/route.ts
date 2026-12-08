import { getPoliticianPhoto } from "@strategy-lab/db";
import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * GET /api/politicians/photo/P000197: a member's official photo, served from
 * the copy the worker stored in MongoDB (never fetched from another site here).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return new NextResponse(null, { status: 401 });
  const { id } = await ctx.params;
  const photo = await getPoliticianPhoto(getDb(), id);
  if (!photo?.data) return new NextResponse(null, { status: 404 });
  const etag = `"${photo._id}-${photo.fetchedAt.getTime()}"`;
  const headers = {
    "Content-Type": photo.contentType ?? "image/jpeg",
    // Portraits rarely change: let the browser keep them for a week.
    "Cache-Control": "private, max-age=604800, stale-while-revalidate=86400",
    ETag: etag,
  };
  if (req.headers.get("if-none-match") === etag)
    return new NextResponse(null, { status: 304, headers });
  return new NextResponse(Buffer.from(photo.data.buffer), { headers });
}
