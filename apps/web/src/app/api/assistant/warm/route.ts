import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { aiStatus, loadedModels, warmModel } from "@/lib/ai/ollama";

export const dynamic = "force-dynamic";

/**
 * Called when an Ask AI box appears: starts loading the local models into
 * memory before the first question, so it doesn't wait a minute for the load.
 * Says whether the main model was already in memory.
 */
export async function POST() {
  const session = await auth();
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = await aiStatus();
  if (!status.available || !status.model || status.settings.cloud.provider !== "off")
    return NextResponse.json({ loaded: null });
  const loaded = (await loadedModels()) ?? [];
  const wanted = [status.model, ...(status.quickModel ? [status.quickModel] : [])];
  for (const m of wanted) if (!loaded.includes(m)) warmModel(m);
  return NextResponse.json({ loaded: loaded.includes(status.model), model: status.model });
}
