import { NextResponse } from "next/server";
import { parseTickers } from "@strategy-lab/shared";
import { auth } from "@/auth";
import { loadQuickLook } from "@/lib/quick-look";

export const dynamic = "force-dynamic";

/** GET /api/quick-look/NVDA: what the quick-look panel shows for one ticker. */
export async function GET(_req: Request, { params }: { params: Promise<{ symbol: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = parseTickers(decodeURIComponent((await params).symbol)).symbols;
  if (parsed.length !== 1) return NextResponse.json({ error: "Not a ticker" }, { status: 400 });
  return NextResponse.json(await loadQuickLook(parsed[0]!));
}
