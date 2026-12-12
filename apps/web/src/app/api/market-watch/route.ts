import { auth } from "@/auth";
import { loadMarketWatch } from "@/lib/market-watch";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!(await auth())?.user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const symbol = (new URL(req.url).searchParams.get("symbol") ?? "SPY").toUpperCase();
  if (!/^[A-Z][A-Z0-9.-]{0,9}$/.test(symbol))
    return Response.json({ error: "Choose one ticker." }, { status: 400 });
  return Response.json(await loadMarketWatch(symbol), { headers: { "Cache-Control": "no-store" } });
}
