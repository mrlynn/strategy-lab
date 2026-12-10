import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { LEARN_EXTRA, TRACKS, lessons } from "@/lib/learn";
import { DocsMobileNav, DocsSide } from "@/components/DocsNav";
import { DocToc } from "@/components/DocToc";
import { DocEnhancer } from "@/components/DocEnhancer";
import { REPO_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return lessons.all().map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const d = lessons.get(slug);
  return { title: `${d.title} (lesson)`, description: d.description };
}

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = lessons.get(slug);
  const list = lessons.all();
  const { prev, next } = lessons.neighbours(slug);
  const n = list.findIndex((d) => d.slug === slug) + 1;
  return (
    <div className="docs-grid">
      <DocsSide
        docs={list}
        sections={TRACKS}
        current={slug}
        base="learn"
        allLabel="All lessons"
        extra={LEARN_EXTRA}
      />
      <article>
        <DocsMobileNav
          docs={list}
          sections={TRACKS}
          current={slug}
          base="learn"
          allLabel="All lessons"
        />
        <Typography variant="overline" color="primary" component="p">
          Lesson {n} of {list.length} · {doc.section}
        </Typography>
        <Typography variant="h2" component="h1" sx={{ mb: 1 }}>
          {doc.title}
        </Typography>
        <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 1.5 }}>
          {doc.description}
        </Typography>
        <Box sx={{ display: "flex", gap: 1, mb: 4 }}>
          {doc.extra.level && (
            <Chip
              size="small"
              label={doc.extra.level}
              color={
                doc.extra.level === "Beginner"
                  ? "success"
                  : doc.extra.level === "Advanced"
                    ? "warning"
                    : "primary"
              }
              variant="outlined"
            />
          )}
          {doc.extra.minutes && (
            <Chip size="small" label={`${doc.extra.minutes} min read`} variant="outlined" />
          )}
        </Box>
        <div className="prose" dangerouslySetInnerHTML={{ __html: doc.html }} />
        <DocEnhancer />
        <nav className="doc-pager" aria-label="More lessons">
          {prev && (
            <a href={`/learn/${prev.slug}/`}>
              <small>Previous lesson</small>
              {prev.title}
            </a>
          )}
          {next && (
            <a className="next" href={`/learn/${next.slug}/`}>
              <small>Next lesson</small>
              {next.title}
            </a>
          )}
        </nav>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
          For learning only: nothing here is financial advice. Spot a mistake?{" "}
          <a
            href={`${REPO_URL}/edit/main/site/content/learn/${slug}.md`}
            target="_blank"
            rel="noopener"
          >
            Suggest a fix on GitHub
          </a>
          .
        </Typography>
      </article>
      <DocToc items={doc.toc} />
    </div>
  );
}
