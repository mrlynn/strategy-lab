import { NextResponse } from "next/server";
import { listRecentJobs } from "@strategy-lab/db";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { toJobView } from "@/lib/jobs";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const jobs = await listRecentJobs(getDb(), 20);
  return NextResponse.json({ jobs: jobs.map(toJobView) });
}
