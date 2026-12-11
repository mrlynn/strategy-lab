import type { Idea } from "@strategy-lab/shared";

/** Packs an idea into a URL-safe string, so a chat answer can link to its full test. */
export function encodeIdea(idea: Idea): string {
  const json = JSON.stringify(idea);
  const b64 =
    typeof Buffer !== "undefined"
      ? Buffer.from(json, "utf8").toString("base64")
      : btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The other way; returns null for anything that isn't valid JSON (the caller still validates it). */
export function decodeIdea(s: string): unknown {
  try {
    const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
    const json =
      typeof Buffer !== "undefined"
        ? Buffer.from(b64, "base64").toString("utf8")
        : decodeURIComponent(escape(atob(b64)));
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** The link to test and check an idea on the Idea to test page. */
export const ideaHref = (idea: Idea) => `/ideas?idea=${encodeIdea(idea)}`;
