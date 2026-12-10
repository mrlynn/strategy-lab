import type { DocMeta } from "@/lib/docs";
import { MobileDocPicker } from "./MobileDocPicker";

type Props = {
  docs: DocMeta[];
  sections: readonly string[];
  current?: string;
  /** "docs" or "learn" */
  base?: string;
  allLabel?: string;
  extra?: { href: string; label: string }[];
};

export function DocsSide({
  docs,
  sections,
  current,
  base = "docs",
  allLabel = "All guides",
  extra = [],
}: Props) {
  return (
    <aside className="docs-side">
      <nav aria-label={allLabel}>
        <ul>
          <li>
            <a href={`/${base}/`} aria-current={current ? undefined : "page"}>
              {allLabel}
            </a>
          </li>
          {extra.map((e) => (
            <li key={e.href}>
              <a href={e.href} aria-current={current === e.href ? "page" : undefined}>
                {e.label}
              </a>
            </li>
          ))}
        </ul>
        {sections.map((s) => (
          <div key={s}>
            <h2>{s}</h2>
            <ul>
              {docs
                .filter((d) => d.section === s)
                .map((d) => (
                  <li key={d.slug}>
                    <a
                      href={`/${base}/${d.slug}/`}
                      aria-current={d.slug === current ? "page" : undefined}
                    >
                      {d.title}
                    </a>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}

export function DocsMobileNav({
  docs,
  sections,
  current,
  base = "docs",
  allLabel = "All guides",
}: Props) {
  return (
    <div className="docs-mobile-nav">
      <MobileDocPicker
        base={base}
        allLabel={allLabel}
        current={current ?? ""}
        groups={sections.map((s) => ({
          section: s,
          docs: docs.filter((d) => d.section === s).map((d) => ({ slug: d.slug, title: d.title })),
        }))}
      />
    </div>
  );
}
