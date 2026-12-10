import type { MetadataRoute } from "next";
import { allDocs } from "@/lib/docs";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/` },
    { url: `${SITE_URL}/docs/` },
    ...allDocs().map((d) => ({ url: `${SITE_URL}/docs/${d.slug}/` })),
  ];
}
