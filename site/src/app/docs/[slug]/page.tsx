import type { Metadata } from "next";
import Typography from "@mui/material/Typography";
import { SECTIONS, allDocs, getDoc, neighbours } from "@/lib/docs";
import { DocsMobileNav, DocsSide } from "@/components/DocsNav";
import { DocToc } from "@/components/DocToc";
import { DocEnhancer } from "@/components/DocEnhancer";
import { REPO_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return allDocs().map((d) => ({ slug: d.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const d = getDoc(slug);
  return { title: d.title, description: d.description };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const doc = getDoc(slug);
  const docs = allDocs();
  const { prev, next } = neighbours(slug);
  return (
    <div className="docs-grid">
      <DocsSide sections={SECTIONS} docs={docs} current={slug} />
      <article>
        <DocsMobileNav sections={SECTIONS} docs={docs} current={slug} />
        <Typography variant="overline" color="primary" component="p">
          {doc.section}
        </Typography>
        <Typography variant="h2" component="h1" sx={{ mb: 1 }}>
          {doc.title}
        </Typography>
        {doc.description && (
          <Typography variant="subtitle1" color="text.secondary" sx={{ mb: 4 }}>
            {doc.description}
          </Typography>
        )}
        <div className="prose" dangerouslySetInnerHTML={{ __html: doc.html }} />
        <DocEnhancer />
        <nav className="doc-pager" aria-label="More guides">
          {prev && (
            <a href={`/docs/${prev.slug}/`}>
              <small>Previous</small>
              {prev.title}
            </a>
          )}
          {next && (
            <a className="next" href={`/docs/${next.slug}/`}>
              <small>Next</small>
              {next.title}
            </a>
          )}
        </nav>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 4 }}>
          Something wrong or unclear on this page?{" "}
          <a
            href={`${REPO_URL}/edit/main/site/content/docs/${slug}.md`}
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
