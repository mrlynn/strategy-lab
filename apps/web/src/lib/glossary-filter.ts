export interface GlossaryEntryData {
  key: string;
  term: string;
  short: string;
  long: string;
  goodBad?: string;
}

export interface GlossarySectionData {
  title: string;
  entries: GlossaryEntryData[];
}

/** Terms whose name or explanation contains every word typed, case ignored. */
export function filterGlossary(
  sections: GlossarySectionData[],
  query: string,
): GlossarySectionData[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return sections;
  return sections
    .map((s) => ({
      ...s,
      entries: s.entries
        .filter((e) => {
          const hay = `${e.term} ${e.key} ${e.short} ${e.long}`.toLowerCase();
          return words.every((w) => hay.includes(w));
        })
        // Terms whose name matches come first.
        .sort(
          (a, b) =>
            Number(!a.term.toLowerCase().includes(words[0]!)) -
            Number(!b.term.toLowerCase().includes(words[0]!)),
        ),
    }))
    .filter((s) => s.entries.length > 0);
}
