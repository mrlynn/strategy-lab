import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import glossary from "../../../../content/glossary.json";
import { LEARN_EXTRA, TRACKS, lessons } from "@/lib/learn";
import { DocsMobileNav, DocsSide } from "@/components/DocsNav";
import { GlossarySearch } from "@/components/GlossarySearch";
import { slugify } from "@/lib/docs";

export const metadata: Metadata = {
  title: "Glossary: every stock and trading term, in plain words",
  description:
    "Every term Strategy Lab uses, from drawdown and Sharpe ratio to VWAP and Form 4, explained in a sentence and a short example. The same text the app shows on hover.",
};

type Entry = { key: string; term: string; short: string; long: string; goodBad?: string };
const SECTIONS = glossary as { title: string; entries: Entry[] }[];

export default function GlossaryPage() {
  const list = lessons.all();
  const total = SECTIONS.reduce((n, s) => n + s.entries.length, 0);
  return (
    <div className="docs-grid">
      <DocsSide
        docs={list}
        sections={TRACKS}
        base="learn"
        allLabel="All lessons"
        current="/learn/glossary/"
        extra={LEARN_EXTRA}
      />
      <article>
        <DocsMobileNav docs={list} sections={TRACKS} base="learn" allLabel="All lessons" />
        <Typography variant="overline" color="primary" component="p">
          Learn
        </Typography>
        <Typography variant="h2" component="h1" sx={{ mb: 1 }}>
          Glossary
        </Typography>
        <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 3 }}>
          Every term Strategy Lab uses, in a sentence and a short example. It&apos;s the same text
          the app shows when you hover a dotted word.
        </Typography>
        <GlossarySearch total={total} />
        {SECTIONS.map((s) => (
          <Box key={s.title} component="section" data-gsection sx={{ mb: 4 }}>
            <Typography
              variant="h3"
              component="h2"
              id={slugify(s.title)}
              sx={{ mb: 1.5, scrollMarginTop: "72px" }}
            >
              {s.title}
            </Typography>
            {s.entries.map((e) => (
              <Box
                key={e.key}
                id={e.key}
                data-term={`${e.term} ${e.short} ${e.long}`.toLowerCase()}
                sx={{ py: 1.5, borderTop: 1, borderColor: "divider", scrollMarginTop: "72px" }}
              >
                <Typography sx={{ fontWeight: 650 }}>{e.term}</Typography>
                <Typography sx={{ mb: 0.5 }}>{e.short}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {e.long}
                </Typography>
                {e.goodBad && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    <strong>What&apos;s good:</strong> {e.goodBad}
                  </Typography>
                )}
              </Box>
            ))}
          </Box>
        ))}
      </article>
      <aside className="docs-toc">
        <nav aria-label="Sections">
          <p>Sections</p>
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.title}>
                <a href={`#${slugify(s.title)}`}>{s.title}</a>
              </li>
            ))}
          </ol>
        </nav>
      </aside>
    </div>
  );
}
