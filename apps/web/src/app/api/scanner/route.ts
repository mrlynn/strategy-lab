import { auth } from "@/auth";
import { scan } from "@/lib/live/scanner";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Live scanner rows: GET /api/scanner?list=sp500|mine */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  const list = new URL(req.url).searchParams.get("list") === "mine" ? "mine" : "sp500";
  return Response.json(await scan(list), { headers: { "Cache-Control": "no-store" } });
}
