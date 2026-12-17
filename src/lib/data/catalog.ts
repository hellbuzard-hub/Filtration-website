import "server-only";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import type { DivisionId } from "@/lib/catalog/divisions";
import { divisionById } from "@/lib/catalog/divisions";
import type { ParsedQuery } from "@/lib/catalog/query";

// Catalog reads for the storefront. The catalog changes only when it is
// re-seeded or edited in admin, so reads are cached for an hour under the
// "catalog" tag; admin edits will revalidate that tag (step 5).
//
// Cache Components are off on this branch because OpenNext can't run them on
// Workers yet, so these use unstable_cache rather than "use cache". Its
// revalidate time also sets the hourly refresh of the pages that read it.
// Results are stored as JSON, so they hold plain values only (no Dates).
const cached = <A extends unknown[], R>(name: string, read: (...args: A) => Promise<R>) =>
  unstable_cache(read, ["catalog", name], { tags: ["catalog"], revalidate: 3600 });

export type VariantView = {
  sku: string;
  name: string;
  priceCents: number;
  packSize: number;
  widthIn: number | null;
  heightIn: number | null;
  depthIn: number | null;
  merv: number | null;
  format: string | null;
  micron: number | null;
  gpd: number | null;
};

export type ProductSummary = {
  slug: string;
  name: string;
  category: string;
  ratedDays: number;
  fromCents: number;
  variantCount: number;
  /** Short spec line for cards: "57 sizes", "3 kits", the main part number. */
  spec: string;
};

export type ProductView = ProductSummary & {
  description: string;
  certifications: string[];
  partNumbers: string[];
  fits: string[];
  variants: VariantView[];
};

const VARIANT_SELECT = {
  sku: true,
  name: true,
  priceCents: true,
  packSize: true,
  widthIn: true,
  heightIn: true,
  depthIn: true,
  merv: true,
  format: true,
  micron: true,
  gpd: true,
} as const;

type VariantRow = Omit<VariantView, "micron" | "format"> & {
  micron: { toNumber(): number } | null;
  format: string | null;
};

const toVariant = (v: VariantRow): VariantView => ({ ...v, micron: v.micron ? v.micron.toNumber() : null });

function summarize(p: {
  slug: string;
  name: string;
  category: string;
  ratedDays: number;
  partNumbers: string[];
  variants: { priceCents: number; name: string }[];
}): ProductSummary {
  const n = p.variants.length;
  const spec =
    p.category === "AIR"
      ? `${n} sizes`
      : p.partNumbers[0] && p.category === "FRIDGE"
        ? `Part ${p.partNumbers[0]}`
        : n > 1
          ? `${n} options`
          : (p.variants[0]?.name ?? "");
  return {
    slug: p.slug,
    name: p.name,
    category: p.category,
    ratedDays: p.ratedDays,
    fromCents: Math.min(...p.variants.map((v) => v.priceCents)),
    variantCount: n,
    spec,
  };
}

const activeVariants = {
  where: { active: true },
  orderBy: [{ priceCents: "asc" as const }, { sku: "asc" as const }],
};

/** Products in a division, in catalog order, grouped by the caller. */
export const getDivisionProducts = cached("division-products", async (id: DivisionId): Promise<ProductSummary[]> => {
  const categories = divisionById(id).categories.map((c) => c.id);
  const rows = await db().product.findMany({
    where: { active: true, category: { in: categories }, variants: { some: { active: true } } },
    select: {
      slug: true,
      name: true,
      category: true,
      ratedDays: true,
      partNumbers: true,
      variants: { ...activeVariants, select: { priceCents: true, name: true } },
    },
  });
  return rows.map(summarize).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
});

export const getProduct = cached("product", async (slug: string): Promise<ProductView | null> => {
  const p = await db().product.findFirst({
    where: { slug, active: true },
    select: {
      slug: true,
      name: true,
      category: true,
      ratedDays: true,
      description: true,
      certifications: true,
      partNumbers: true,
      fits: true,
      variants: {
        where: { active: true },
        orderBy: [{ depthIn: "asc" }, { widthIn: "asc" }, { heightIn: "asc" }, { priceCents: "asc" }, { sku: "asc" }],
        select: VARIANT_SELECT,
      },
    },
  });
  if (!p || p.variants.length === 0) return null;
  return {
    ...summarize(p),
    description: p.description,
    certifications: p.certifications,
    partNumbers: p.partNumbers,
    fits: p.fits,
    variants: p.variants.map(toVariant),
  };
});

/** The MERV ratings sold for air filters, with each product's slug. */
export const getAirLines = cached("air-lines", async (): Promise<{ merv: number; slug: string; name: string }[]> => {
  const rows = await db().product.findMany({
    where: { active: true, category: "AIR" },
    select: { slug: true, name: true, variants: { where: { active: true }, select: { merv: true }, take: 1 } },
  });
  return rows
    .flatMap((r) => (r.variants[0]?.merv ? [{ merv: r.variants[0].merv, slug: r.slug, name: r.name }] : []))
    .sort((a, b) => a.merv - b.merv);
});

export const getActiveProductSlugs = cached(
  "active-slugs",
  async (): Promise<{ slug: string; updatedAt: string }[]> => {
    const rows = await db().product.findMany({
      where: { active: true },
      select: { slug: true, updatedAt: true },
      orderBy: { slug: "asc" },
    });
    return rows.map((r) => ({ slug: r.slug, updatedAt: r.updatedAt.toISOString() }));
  },
);

// ─────────── Find my filter ───────────

export type SizeMatch = { product: ProductSummary; merv: number | null; variants: VariantView[] };

export type SearchResult =
  | { kind: "size"; matches: SizeMatch[]; nearby: string[] }
  | { kind: "text"; byPart: ProductSummary[]; byText: ProductSummary[]; brandFilters: ProductSummary[] };

const SUMMARY_SELECT = {
  slug: true,
  name: true,
  category: true,
  ratedDays: true,
  partNumbers: true,
  variants: { ...activeVariants, select: { priceCents: true, name: true } },
} as const;

const RESULT_LIMIT = 24;

export const searchCatalog = cached("search", async (q: ParsedQuery): Promise<SearchResult> => {
  if (q.kind === "size") {
    const variants = await db().variant.findMany({
      where: {
        active: true,
        product: { active: true, category: "AIR" },
        widthIn: q.width,
        heightIn: q.height,
        ...(q.depth === undefined ? {} : { depthIn: q.depth }),
      },
      orderBy: [{ merv: "asc" }, { depthIn: "asc" }],
      select: { ...VARIANT_SELECT, product: { select: SUMMARY_SELECT } },
    });
    const byProduct = new Map<string, SizeMatch>();
    for (const { product, ...v } of variants) {
      const m = byProduct.get(product.slug) ?? { product: summarize(product), merv: v.merv, variants: [] };
      m.variants.push(toVariant(v));
      byProduct.set(product.slug, m);
    }
    let nearby: string[] = [];
    if (byProduct.size === 0) {
      // Offer the depths we do carry for that face size, or none.
      const other = await db().variant.findMany({
        where: { active: true, product: { active: true, category: "AIR" }, widthIn: q.width, heightIn: q.height },
        distinct: ["depthIn"],
        orderBy: { depthIn: "asc" },
        select: { widthIn: true, heightIn: true, depthIn: true },
      });
      nearby = other.map((o) => `${o.widthIn}x${o.heightIn}x${o.depthIn}`);
    }
    return { kind: "size", matches: [...byProduct.values()], nearby };
  }

  // Part numbers: compare with punctuation removed, exact or as a prefix of
  // at least 4 characters ("DA29" finds DA29-00020B).
  const partIds = q.code
    ? await db().$queryRaw<{ id: string }[]>`
        SELECT p.id FROM "Product" p
        WHERE p.active AND EXISTS (
          SELECT 1 FROM unnest(p."partNumbers") AS pn
          WHERE regexp_replace(pn, '[^A-Z0-9]', '', 'g') = ${q.code}
             OR (length(${q.code}) >= 4 AND regexp_replace(pn, '[^A-Z0-9]', '', 'g') LIKE ${q.code} || '%')
        )
        LIMIT ${RESULT_LIMIT}`
    : [];

  // Words: every word must appear in the name, description or fits list.
  const textIds =
    q.words.length > 0
      ? await db().$queryRaw<{ id: string }[]>`
          SELECT p.id FROM "Product" p
          WHERE p.active AND (
            SELECT bool_and(
              (p.name || ' ' || p.description || ' ' || array_to_string(p.fits, ' ') || ' ' || array_to_string(p."partNumbers", ' '))
              ILIKE '%' || replace(replace(replace(w, '\\', '\\\\'), '%', '\\%'), '_', '\\_') || '%'
            )
            FROM unnest(${q.words}::text[]) AS w
          )
          ORDER BY p.name
          LIMIT ${RESULT_LIMIT}`
      : [];

  const brandIds =
    q.appliance && partIds.length === 0
      ? await db().$queryRaw<{ id: string }[]>`
          SELECT p.id FROM "Product" p
          WHERE p.active AND p.category = 'FRIDGE' AND p.name ~* ${`\\m${q.appliance.search}\\M`}
          ORDER BY p.name`
      : [];

  const ids = [...new Set([...partIds, ...textIds, ...brandIds].map((r) => r.id))];
  const rows = ids.length
    ? await db().product.findMany({
        where: { id: { in: ids }, variants: { some: { active: true } } },
        select: { id: true, ...SUMMARY_SELECT },
      })
    : [];
  const byId = new Map(rows.map((r) => [r.id, summarize(r)]));
  const pick = (list: { id: string }[], skip = new Set<string>()) =>
    list.flatMap((r) => (skip.has(r.id) ? [] : byId.has(r.id) ? [byId.get(r.id)!] : []));
  const partSet = new Set(partIds.map((r) => r.id));
  return {
    kind: "text",
    byPart: pick(partIds),
    byText: pick(textIds, partSet),
    brandFilters: pick(brandIds, partSet),
  };
});
