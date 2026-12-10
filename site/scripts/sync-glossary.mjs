// Copies the app's glossary (packages/shared/src/glossary.ts) into content/glossary.json,
// so the site's glossary always uses the same wording as the app.
// Run after the app's glossary changes:  npm run sync:glossary   (Node 22.18+ reads .ts directly)
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const src = new URL("../../packages/shared/src/glossary.ts", import.meta.url);
const { GLOSSARY_SECTIONS } = await import(src.href);
const out = GLOSSARY_SECTIONS.map((s) => ({
  title: s.title,
  entries: Object.entries(s.entries).map(([key, e]) => ({
    key,
    ...e,
    // Keep the public site's stock-award example a round, generic number.
    long: e.long.replace(/grant you [\d,]+ RSUs/, "grant you 1,000 RSUs"),
  })),
}));
const file = fileURLToPath(new URL("../content/glossary.json", import.meta.url));
writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
console.log(`Wrote ${out.reduce((n, s) => n + s.entries.length, 0)} terms in ${out.length} sections to content/glossary.json`);
