import { alertEventsSince, getDesk } from "@strategy-lab/db";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Alerts that went off after `since` (ISO time), for the pop-ups. Without
 * `since` it only returns the server's clock, so a new window starts from now
 * instead of replaying old alerts.
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  const since = new URL(req.url).searchParams.get("since");
  const now = new Date();
  const from = since ? new Date(since) : null;
  const db = getDb();
  const desk = await getDesk(db);
  const prefs = { notify: desk.notify, sound: desk.sound };
  if (!from || Number.isNaN(from.getTime()))
    return Response.json({ now: now.toISOString(), events: [], ...prefs });
  // Never look back more than a day.
  const floor = new Date(Math.max(from.getTime(), now.getTime() - 86_400_000));
  const events = await alertEventsSince(db, floor);
  return Response.json(
    {
      now: now.toISOString(),
      ...prefs,
      events: events.map((e) => ({
        id: e._id.toHexString(),
        kind: e.kind,
        symbol: e.symbol ?? null,
        title: e.title,
        body: e.body,
        href: e.href ?? null,
        at: e.at.toISOString(),
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
