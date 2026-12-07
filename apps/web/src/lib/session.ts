import "server-only";
import { auth } from "@/auth";

/** Re-check the session inside server actions and route handlers. */
export async function requireSession() {
  const session = await auth();
  if (!session?.user) throw new Error("Not signed in");
  return session;
}
