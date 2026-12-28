import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  const base = env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/account", "/admin", "/api/", "/find"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
