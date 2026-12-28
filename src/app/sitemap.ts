import type { MetadataRoute } from "next";
import { getActiveProductSlugs } from "@/lib/data/catalog";
import { DIVISION_IDS } from "@/lib/catalog/divisions";
import { env } from "@/lib/env";

/** Public pages only; account and admin pages are private and left out. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "");
  const products = await getActiveProductSlugs();
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/services`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/pricing`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/request`, changeFrequency: "yearly", priority: 0.8 },
    { url: `${base}/shop`, changeFrequency: "weekly", priority: 0.7 },
    ...DIVISION_IDS.map((d) => ({ url: `${base}/shop/${d}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    { url: `${base}/support`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
    ...products.map((p) => ({
      url: `${base}/products/${p.slug}`,
      lastModified: p.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
