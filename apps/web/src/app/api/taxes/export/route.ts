import { auth } from "@/auth";
import { exportCsv, exportJson, exportMarkdown } from "@/lib/tax-export";
import { loadTaxes } from "@/lib/taxes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Downloads one tax year for tax software or a preparer.
 * GET /api/taxes/export?year=2026&format=csv|md|json
 * Built on this computer from the local database; nothing is sent anywhere.
 */
export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return new Response("Unauthorized", { status: 401 });
  const url = new URL(req.url);
  const year = Number(url.searchParams.get("year"));
  if (!Number.isInteger(year) || year < 1990 || year > 2100)
    return new Response("Pick a tax year", { status: 400 });
  const format = url.searchParams.get("format") ?? "csv";
  const v = await loadTaxes(year);
  const headers = (type: string, ext: string) => ({
    "Content-Type": `${type}; charset=utf-8`,
    "Content-Disposition": `attachment; filename="investment-taxes-${year}.${ext}"`,
    "Cache-Control": "no-store",
  });
  if (format === "md")
    return new Response(exportMarkdown(v), { headers: headers("text/markdown", "md") });
  if (format === "json")
    return new Response(JSON.stringify(exportJson(v), null, 2), {
      headers: headers("application/json", "json"),
    });
  return new Response(exportCsv(v), { headers: headers("text/csv", "csv") });
}
