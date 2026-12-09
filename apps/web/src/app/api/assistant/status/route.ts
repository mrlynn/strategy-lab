import { getAiUsage } from "@strategy-lab/db";
import { CLOUD_MODELS } from "@strategy-lab/shared";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { cloudKeyPresent } from "@/lib/ai/claude";
import { aiStatus } from "@/lib/ai/ollama";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = await aiStatus();
  const c = status.settings.cloud;
  const cloud =
    c.provider !== "off" && cloudKeyPresent()
      ? {
          label: CLOUD_MODELS[c.provider].label,
          monthlyCap: c.monthlyCap,
          spent: (await getAiUsage(getDb())).costUsd,
        }
      : null;
  return NextResponse.json({ ...status, cloud });
}
