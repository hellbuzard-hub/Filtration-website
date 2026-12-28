import { BRAND, TAGLINE } from "@/lib/brand";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { env } from "@/lib/env";

/** Absolute address for structured data, which can't use relative links. */
export const absolute = (path: string) => new URL(path, env("NEXT_PUBLIC_SITE_URL")).toString();

/** Structured data for search engines. "<" is escaped so no text can close the script tag. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export const AREA_SERVED = ["Dayton, Ohio", "Springfield, Ohio"].map((name) => ({ "@type": "City", name }));
const providerRef = () => ({ "@id": absolute("/#organization") });

/** Only what is true today: no street address, phone number, opening hours or reviews to publish yet. */
export const organization = () => ({
  "@type": "Organization",
  "@id": absolute("/#organization"),
  name: BRAND,
  slogan: TAGLINE,
  url: absolute("/"),
  logo: absolute("/apple-icon.png"),
  email: SUPPORT_EMAIL,
  areaServed: AREA_SERVED,
});

export const website = () => ({
  "@type": "WebSite",
  "@id": absolute("/#website"),
  name: BRAND,
  url: absolute("/"),
  publisher: providerRef(),
});

export const service = (s: { id: string; name: string; description: string; audience?: string }) => ({
  "@type": "Service",
  "@id": absolute(`/services#${s.id}`),
  name: s.name,
  description: s.description,
  provider: providerRef(),
  areaServed: AREA_SERVED,
  ...(s.audience && { audience: { "@type": "Audience", audienceType: s.audience } }),
});

export const breadcrumbs = (items: readonly (readonly [name: string, path: string])[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: absolute(path),
  })),
});
