import { auth } from "@/auth";
import { loadOvernight } from "@/lib/live/overnight";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Everything on the Overnight page: GET /api/overnight */
export async function GET() {
  const session = await auth();
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  return Response.json(await loadOvernight(), { headers: { "Cache-Control": "no-store" } });
}
