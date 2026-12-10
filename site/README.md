# strategy-lab.mlynn.dev

The public marketing site and install guide for Strategy Lab: a home page, and step-by-step guides
for every piece of the stack. Next.js (static export) and Material UI, like the app. It has its own
`package.json` and isn't part of the app's npm workspaces.

```sh
cd site
npm install
npm run dev        # http://localhost:3000 (stop the app first, or use: npx next dev -p 3100)
npm run build      # static site in site/out
```

## Where things are

| Path | What |
| --- | --- |
| `src/app/page.tsx` | Home page |
| `content/docs/*.md` | The guides. Front matter sets title, description, section and order. |
| `src/lib/docs.ts` | Turns the guides into pages. Sections are listed in `SECTIONS`. |
| `public/shots/` | Screenshots (demo data only, names masked), WebP, 1600 px wide |
| `public/media/` | The 87-second tour video and its poster (copies of `docs/media`) |

Guides are plain markdown with two extras:

```text
:::os
@mac
Mac steps (markdown)
@windows
Windows steps
@linux
Linux steps
:::

:::note Optional title
A callout. Also :::tip and :::warning.
:::
```

`@docker` and `@atlas` also work as tabs. The tabs start on the reader's own system and stay in step
across the page. Links to other guides are written as `quick-start.md` and become `/docs/quick-start/`.

## Keeping the guides in step with the app

The repo's own setup guides live in `docs/setup`. When setup changes (the wizard, a new key, a new
step), update both. The site's guides are longer and split by component; `docs/setup` stays the short
version that ships with the code.

## Hosting (Vercel)

One-time setup in Vercel:

1. **Add New › Project**, import `mrlynn/strategy-lab`.
2. **Root Directory**: `site`. Framework: Next.js (detected). Leave build settings as they are.
3. **Domains**: add `strategy-lab.mlynn.dev`. In the DNS for `mlynn.dev`, add a `CNAME` record
   `strategy-lab` → `cname.vercel-dns.com` (Vercel shows the exact value).

`vercel.json` skips a deploy when a commit doesn't touch `site/` or `docs/media`, so app changes don't
rebuild the site.
