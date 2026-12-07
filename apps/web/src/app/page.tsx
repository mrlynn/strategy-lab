import { loadOnboarding } from "@strategy-lab/db";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Home: the guided Start here page until it's finished, then the daily Today page. */
export default async function HomePage() {
  const { progress } = await loadOnboarding(getDb());
  redirect(progress.finished ? "/today" : "/start");
}
