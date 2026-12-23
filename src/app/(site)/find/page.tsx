import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { FindForm } from "@/components/layout/find-form";
import { ProductCard } from "@/components/product/product-card";
import { searchCatalog, type ProductSummary } from "@/lib/data/catalog";
import { parseQuery, sizeLabel, type ParsedQuery } from "@/lib/catalog/query";
import { installedCents } from "@/lib/subscriptions/visits";
import { safeText } from "@/lib/validation";

export const metadata: Metadata = { title: "Find my filter", robots: { index: false } };

const querySchema = z.object({ q: safeText(80).optional().catch(undefined) });

export default function FindPage({ searchParams }: PageProps<"/find">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14">
      <h1 className="text-3xl font-bold font-plate sm:text-4xl">Find my filter</h1>
      <Suspense fallback={<div className="mt-6 h-11 max-w-2xl rounded-field bg-white" />}>
        <Results searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const HELP = [
  ["A filter size", "16x25x1 or 20 × 20 × 4, as printed on the frame of an air filter"],
  ["A part number", "EDR1RXD1, MWF, DA29-00020B, or another number printed on the old cartridge"],
  ["A refrigerator model", "From the sticker inside the fridge, like WRS325SDHZ"],
  ["What it is", "ice machine, big blue carbon, hood filter, hydraulic"],
] as const;

async function Results({ searchParams }: Pick<PageProps<"/find">, "searchParams">) {
  const { q } = querySchema.parse(await searchParams);
  const parsed = q ? parseQuery(q) : null;

  return (
    <>
      <div className="mt-6 max-w-2xl">
        <FindForm defaultValue={q} size="md" />
      </div>
      {parsed ? (
        <Matches query={q!} parsed={parsed} />
      ) : (
        <dl className="mt-8 grid max-w-3xl gap-5 sm:grid-cols-2">
          {HELP.map(([t, d]) => (
            <div key={t}>
              <dt className="font-semibold">{t}</dt>
              <dd className="mt-1 text-housing-700">{d}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

async function Matches({ query, parsed }: { query: string; parsed: ParsedQuery }) {
  const result = await searchCatalog(parsed);

  if (result.kind === "size") {
    const label = sizeLabel(parsed as Extract<ParsedQuery, { kind: "size" }>);
    if (result.matches.length === 0) {
      return (
        <Empty query={query}>
          We don&apos;t stock a {label} air filter yet.
          {result.nearby.length > 0 && (
            <>
              {" "}
              At that face size we carry{" "}
              {result.nearby.map((s, i) => (
                <span key={s}>
                  {i > 0 && ", "}
                  <Link href={`/find?q=${s}`} className="font-semibold text-clearwater-600 hover:underline">
                    {s.replaceAll("x", " × ")}
                  </Link>
                </span>
              ))}
              .
            </>
          )}
        </Empty>
      );
    }
    return (
      <section aria-labelledby="results-title" className="mt-10">
        <h2 id="results-title" className="text-xl font-bold font-plate">
          {label} air filters
        </h2>
        <p className="mt-1 text-housing-700">
          Higher MERV catches finer particles. MERV 8 suits most homes; MERV 11 helps with pets and allergies.
        </p>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.matches.flatMap((m) =>
            m.variants.map((v) => (
              <li key={v.sku}>
                <ProductCard
                  product={m.product}
                  sku={v.sku}
                  priceCents={installedCents(v)}
                  detail={`${v.name} in, MERV ${v.merv}`}
                />
              </li>
            )),
          )}
        </ul>
      </section>
    );
  }

  const appliance = parsed.kind === "text" ? parsed.appliance : undefined;
  const none = result.byPart.length + result.byText.length + result.brandFilters.length === 0;
  if (none) {
    return (
      <Empty query={query}>
        Nothing matched. Try the part number printed on the filter itself, or browse by division.
      </Empty>
    );
  }
  return (
    <div className="mt-10 space-y-12">
      <Group id="part" title="Matches that part number" list={result.byPart} />
      {appliance && result.brandFilters.length > 0 && (
        <Group
          id="brand"
          title={`Filters for ${appliance.brand} refrigerators`}
          note={`${query.toUpperCase()} looks like a ${appliance.brand} refrigerator model. These brands use several filter shapes, so match the part number on the filter in your fridge, or its shape, to one below.`}
          list={result.brandFilters}
        />
      )}
      <Group id="text" title={result.byPart.length ? "Also related" : "Matching filters"} list={result.byText} />
    </div>
  );
}

function Group({ id, title, note, list }: { id: string; title: string; note?: string; list: ProductSummary[] }) {
  if (list.length === 0) return null;
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-xl font-bold font-plate">
        {title}
      </h2>
      {note && <p className="mt-1 max-w-[70ch] text-housing-700">{note}</p>}
      <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => (
          <li key={p.slug}>
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Empty({ query, children }: { query: string; children: React.ReactNode }) {
  return (
    <div className="mt-10 max-w-2xl rounded-panel border border-line bg-white p-6" role="status">
      <p className="font-semibold">No filters found for “{query}”</p>
      <p className="mt-2 text-housing-700">{children}</p>
      <p className="mt-4 flex flex-wrap gap-2">
        <Link href="/shop/air" className="btn min-h-10 text-sm btn-outline">
          Air
        </Link>
        <Link href="/shop/water" className="btn min-h-10 text-sm btn-outline">
          Water
        </Link>
        <Link href="/shop/industrial" className="btn min-h-10 text-sm btn-outline">
          Industrial
        </Link>
      </p>
    </div>
  );
}
