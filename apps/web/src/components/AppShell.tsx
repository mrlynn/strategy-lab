import { loadOnboarding } from "@strategy-lab/db";
import { auth, signOut } from "@/auth";
import { getDb } from "@/lib/db";
import { appearanceCss, loadSettings } from "@/lib/settings";
import { DailyTip } from "./learning/DailyTip";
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
  const [session, onboarding, settings] = await Promise.all([
    auth(),
    onboardingState(),
    loadSettings(),
  ]);
  const css = appearanceCss(settings.appearance);
  return (
    <>
      {/* Accent color and text size from Settings > Appearance. */}
      {css && (
        <style precedence="default" href="appearance-settings">
          {css}
        </style>
      )}
      <AppFrame
        onboarding={onboarding}
        userName={session?.user ? (session.user.name ?? session.user.email ?? "You") : null}
        signOutAction={signOutAction}
        ticker={<TickerStrip />}
      >
        {children}
      </AppFrame>
      <DailyTip appearance={settings.appearance} />
    </>
  );
}
