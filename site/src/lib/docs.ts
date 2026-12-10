/**
 * Loads the guides in content/docs/*.md at build time and turns them into HTML.
 *
 * Each file starts with a small front matter block (title, description, section, order).
 * Two extras on top of plain markdown:
 *   :::os ... @mac ... @windows ... @linux ... :::   one panel per computer, shown as tabs
 *   :::note / :::tip / :::warning ... :::            a coloured callout box
 *   :::check Question? ... :::                       a self-check question; the answer opens on click
 */
import fs from "node:fs";
import path from "node:path";
import { Marked, type Tokens } from "marked";

export const SECTIONS = [
  "Getting started",
  "Install the stack",
  "Data feeds and keys",
  "Using Strategy Lab",
  "Reference",
] as const;
export type Section = (typeof SECTIONS)[number];

export type DocMeta = {
  slug: string;
  title: string;
  description: string;
  section: string;
  order: number;
  /** Any other front matter (lessons use level, minutes). */
  extra: Record<string, string>;
};
export type Doc = DocMeta & { html: string; toc: { id: string; label: string }[] };

function parseFile(dir: string, file: string): { meta: Record<string, string>; body: string } {
  const raw = fs.readFileSync(path.join(dir, file), "utf8");
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`${file}: missing front matter`);
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0)
      meta[line.slice(0, i).trim()] = line
        .slice(i + 1)
        .trim()
        .replace(/^"(.*)"$/, "$1");
  }
  return { meta, body: raw.slice(m[0].length) };
}

/** A folder of markdown pages, grouped into ordered sections. */
export function collection(folder: string, sections: readonly string[], urlBase: string) {
  const dir = path.join(process.cwd(), "content", folder);
  let cache: DocMeta[] | null = null;
  const all = (): DocMeta[] => {
    if (cache) return cache;
    const list = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".md"))
      .map((f) => {
        const { meta } = parseFile(dir, f);
        if (!sections.includes(meta.section))
          throw new Error(`${folder}/${f}: unknown section "${meta.section}"`);
        const { title, description, section, order, ...extra } = meta;
        return {
          slug: f.replace(/\.md$/, ""),
          title,
          description: description ?? "",
          section,
          order: Number(order ?? 99),
          extra,
        };
      });
    list.sort(
      (a, b) => sections.indexOf(a.section) - sections.indexOf(b.section) || a.order - b.order,
    );
    cache = list;
    return list;
  };
  const get = (slug: string): Doc => {
    const meta = all().find((d) => d.slug === slug);
    if (!meta) throw new Error(`No page ${folder}/${slug}`);
    const { body } = parseFile(dir, `${slug}.md`);
    const toc: { id: string; label: string }[] = [];
    return { ...meta, html: render(body, toc, urlBase), toc };
  };
  const neighbours = (slug: string): { prev?: DocMeta; next?: DocMeta } => {
    const list = all();
    const i = list.findIndex((d) => d.slug === slug);
    return { prev: list[i - 1], next: list[i + 1] };
  };
  return { all, get, neighbours, sections };
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/<[^>]+>/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const LANG_LABEL: Record<string, string> = {
  sh: "Terminal",
  bash: "Terminal",
  powershell: "PowerShell",
  ps1: "PowerShell",
  env: ".env.local",
  json: "JSON",
  text: "",
};

function makeMarked(toc: { id: string; label: string }[], urlBase: string) {
  const md = new Marked({ gfm: true });
  md.use({
    renderer: {
      heading(
        this: { parser: { parseInline: (t: Tokens.Heading["tokens"]) => string } },
        { tokens, depth, text }: Tokens.Heading,
      ) {
        const inner = this.parser.parseInline(tokens);
        const id = slugify(text);
        if (depth === 2) toc.push({ id, label: inner.replace(/<[^>]+>/g, "") });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a>${inner}</h${depth}>\n`;
      },
      link(
        this: { parser: { parseInline: (t: Tokens.Link["tokens"]) => string } },
        { href, title, tokens }: Tokens.Link,
      ) {
        const inner = this.parser.parseInline(tokens);
        let url = href;
        // "quick-start.md" links within the same collection; "docs:quick-start.md" or
        // "learn:moving-averages.md" link across collections.
        const local = url.match(/^(?:(docs|learn):)?([a-z0-9-]+)\.md(#.*)?$/);
        if (local) url = `/${local[1] ?? urlBase}/${local[2]}/${local[3] ?? ""}`;
        const ext = /^https?:/.test(url);
        const t = title ? ` title="${escapeHtml(title)}"` : "";
        return `<a href="${escapeHtml(url)}"${t}${ext ? ' target="_blank" rel="noopener"' : ""}>${inner}</a>`;
      },
      code({ text, lang }: Tokens.Code) {
        const l = (lang ?? "").trim();
        const label = LANG_LABEL[l] ?? l;
        return `<div class="code"><div class="code-bar"><span>${escapeHtml(label)}</span><button type="button" class="copy" data-copy>Copy</button></div><pre><code>${escapeHtml(text)}</code></pre></div>\n`;
      },
      table(this: unknown, token: Tokens.Table) {
        const cell = (c: Tokens.TableCell, tag: string) =>
          `<${tag}${c.align ? ` style="text-align:${c.align}"` : ""}>${md.parseInline(c.text) as string}</${tag}>`;
        const head = `<tr>${token.header.map((c) => cell(c, "th")).join("")}</tr>`;
        const rows = token.rows
          .map((r) => `<tr>${r.map((c) => cell(c, "td")).join("")}</tr>`)
          .join("");
        return `<div class="table-wrap"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>\n`;
      },
    },
  });
  return md;
}

const OS_LABEL: Record<string, string> = {
  mac: "Mac",
  windows: "Windows",
  linux: "Linux",
  docker: "Docker",
  atlas: "Atlas",
};

function render(body: string, toc: { id: string; label: string }[], urlBase: string): string {
  const md = makeMarked(toc, urlBase);
  const inner = makeMarked([], urlBase);
  // Custom blocks first, rendered with a renderer that doesn't add to the table of contents.
  const withBlocks = body.replace(
    /^:::(\w+)[ \t]*(.*)\n([\s\S]*?)\n:::[ \t]*$/gm,
    (_all, kind: string, title: string, content: string) => {
      if (kind === "os") {
        const parts = content.split(/^@(\w+)[ \t]*$/m).slice(1);
        const tabs: { key: string; html: string }[] = [];
        for (let i = 0; i < parts.length; i += 2)
          tabs.push({ key: parts[i], html: inner.parse(parts[i + 1].trim()) as string });
        const bar = tabs
          .map(
            (t) =>
              `<button type="button" role="tab" data-os="${t.key}">${OS_LABEL[t.key] ?? t.key}</button>`,
          )
          .join("");
        const panels = tabs
          .map(
            (t) =>
              `<div class="os-panel" role="tabpanel" data-os="${t.key}"><p class="os-label">${OS_LABEL[t.key] ?? t.key}</p>${t.html}</div>`,
          )
          .join("");
        return `<div class="os-tabs" data-os-tabs><div class="os-bar" role="tablist">${bar}</div>${panels}</div>\n`;
      }
      if (kind === "check") {
        return `<details class="check"><summary>${escapeHtml(title || "Check yourself")}</summary><div class="check-body">${inner.parse(content.trim()) as string}</div></details>\n`;
      }
      const heading = title ? `<p class="callout-title">${escapeHtml(title)}</p>` : "";
      return `<div class="callout callout-${kind}">${heading}${inner.parse(content.trim()) as string}</div>\n`;
    },
  );
  return md.parse(withBlocks) as string;
}

export const docs = collection("docs", SECTIONS, "docs");
export const allDocs = docs.all;
export const getDoc = docs.get;
export const neighbours = docs.neighbours;
