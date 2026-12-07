import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/auth";
import { searchSymbols } from "@/lib/research";

export const dynamic = "force-dynamic";

/** GET /api/symbols?q=apple: up to 10 matching tickers for the search box. */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 60);
  return NextResponse.json({ results: await searchSymbols(q) });
}
