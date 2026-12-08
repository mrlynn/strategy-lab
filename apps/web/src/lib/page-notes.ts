/** Which "What this page means" notes have been folded away, kept in a cookie. */
export const HIDDEN_NOTES_COOKIE = "hidden-page-notes";
export const MAX_HIDDEN_NOTES = 60;

export function parseHiddenNotes(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(decodeURIComponent(raw));
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Notes are remembered per kind of page, so every pot or stock page shares one choice. */
export function noteKey(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  return "/" + parts.slice(0, 1).join("/") + (parts.length > 1 ? "/*" : "");
}
