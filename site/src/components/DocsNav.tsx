import { SECTIONS, type DocMeta } from "@/lib/docs";
import { MobileDocPicker } from "./MobileDocPicker";

export function DocsSide({ docs, current }: { docs: DocMeta[]; current?: string }) {
  return (
    <aside className="docs-side">
      <nav aria-label="Guides">
        <ul>
          <li>
            <a href="/docs/" aria-current={current ? undefined : "page"}>
              All guides
            </a>
          </li>
        </ul>
        {SECTIONS.map((s) => (
          <div key={s}>
            <h2>{s}</h2>
            <ul>
              {docs
                .filter((d) => d.section === s)
                .map((d) => (
                  <li key={d.slug}>
                    <a
                      href={`/docs/${d.slug}/`}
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

export function DocsMobileNav({ docs, current }: { docs: DocMeta[]; current?: string }) {
  return (
    <div className="docs-mobile-nav">
      <MobileDocPicker
        current={current ?? ""}
        groups={SECTIONS.map((s) => ({
          section: s,
          docs: docs.filter((d) => d.section === s).map((d) => ({ slug: d.slug, title: d.title })),
        }))}
      />
    </div>
  );
}
