import { NextResponse } from "next/server";
import { getJob } from "@strategy-lab/db";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { toJobView } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await ctx.params;
  const job = await getJob(getDb(), id);
  if (!job) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ job: toJobView(job) });
}
