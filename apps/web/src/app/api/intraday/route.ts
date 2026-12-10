import { isTimeframe, parseTickers } from "@strategy-lab/shared";
import { auth } from "@/auth";
import { loadIntraday } from "@/lib/live/intraday";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Minute candles for one stock: GET /api/intraday?symbol=AAPL&tf=5Min&days=1 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  const q = new URL(req.url).searchParams;
  const symbols = parseTickers(q.get("symbol") ?? "").symbols;
  if (symbols.length !== 1) return Response.json({ error: "Pick one ticker." }, { status: 400 });
  const tf = q.get("tf");
  const timeframe = isTimeframe(tf) ? tf : "5Min";
  const days = Math.min(5, Math.max(1, Number(q.get("days")) || 1));
  return Response.json(await loadIntraday(symbols[0]!, timeframe, days), {
    headers: { "Cache-Control": "no-store" },
  });
}
