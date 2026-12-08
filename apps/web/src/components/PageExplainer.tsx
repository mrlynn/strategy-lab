import { cookies } from "next/headers";
import { HIDDEN_NOTES_COOKIE, parseHiddenNotes } from "@/lib/page-notes";
import { loadSettings } from "@/lib/settings";
import { PageNote } from "./PageNote";

/**
 * The "what does this page mean?" answer at the top of a beginner page. It can
 * be folded away once read; the choice is remembered per page in a cookie, so
 * the page comes back the same way without a flash. Settings > Appearance can
 * fold them all away at once.
 */
export async function PageExplainer({ children }: { children: React.ReactNode }) {
  const [jar, settings] = await Promise.all([cookies(), loadSettings()]);
  const hidden = parseHiddenNotes(jar.get(HIDDEN_NOTES_COOKIE)?.value);
  return (
    <PageNote hiddenPaths={hidden} foldAll={!settings.appearance.pageNotes}>
      {children}
    </PageNote>
  );
}
