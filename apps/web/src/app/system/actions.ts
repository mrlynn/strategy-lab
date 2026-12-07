"use server";

import { enqueueJob } from "@strategy-lab/db";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/session";

export async function queueTestJob(): Promise<{ id: string }> {
  await requireSession();
  const { id } = await enqueueJob(getDb(), "echo", {
    steps: 10,
    stepMs: 500,
    message: "Hello from the web app",
  });
  return { id: id.toHexString() };
}
