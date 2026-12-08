import { loadOnboarding } from "@strategy-lab/db";
import { auth, signOut } from "@/auth";
import { getDb } from "@/lib/db";
import { AppFrame } from "./nav/AppFrame";
import { TickerStrip } from "./ticker/TickerStrip";

async function onboardingState() {
  try {
    const { progress } = await loadOnboarding(getDb());
    return { finished: progress.finished, doneCount: progress.doneCount, total: progress.total };
  } catch {
    return { finished: false, doneCount: 0, total: 4 };
  }
}

async function signOutAction() {
  "use server";
  await signOut({ redirectTo: "/sign-in" });
}

/** Every signed-in page: the sidebar, the price ticker, and the page itself. */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const [session, onboarding] = await Promise.all([auth(), onboardingState()]);
  return (
    <AppFrame
      onboarding={onboarding}
      userName={session?.user ? (session.user.name ?? session.user.email ?? "You") : null}
      signOutAction={signOutAction}
      ticker={<TickerStrip />}
    >
      {children}
    </AppFrame>
  );
}
