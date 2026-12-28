import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { OutsideArea } from "@/components/layout/outside-area";
import { OptionPanel, OptionPanelWithParams } from "@/components/product/option-panel";
import { breadcrumbs, JsonLd } from "@/components/seo/json-ld";
import { getActiveProductSlugs, getAirLines, getProduct } from "@/lib/data/catalog";
import { isEquipmentFilter, placeCategory } from "@/lib/catalog/divisions";
import { intervalLabel } from "@/lib/subscriptions/schedule";
import { slugSchema } from "@/lib/validation";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";

export async function generateStaticParams() {
  return (await getActiveProductSlugs()).map(({ slug }) => ({ slug }));
}

async function load(raw: string) {
  const slug = slugSchema.safeParse(raw);
  return slug.success ? getProduct(slug.data) : null;
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return { title: "Filter not found" };
  return { title: p.name, description: p.description, alternates: { canonical: `/products/${p.slug}` } };
}

export default async function ProductPage({ params }: PageProps<"/products/[slug]">) {
  const p = await load((await params).slug);
  if (!p) notFound();
  const place = placeCategory(p.category);
  const airLines = p.category === "AIR" ? await getAirLines() : undefined;
  const panel = { product: p, variants: p.variants, airLines };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12">
      {place && (
        <JsonLd
          data={breadcrumbs([
            ["Filters", "/shop"],
            [place.division.name, `/shop/${place.division.id}`],
            [p.name, `/products/${p.slug}`],
          ])}
        />
      )}
      {place && (
        <nav aria-label="Breadcrumb" className="text-sm text-housing-500">
          <ol className="flex flex-wrap items-center gap-1">
            <li>
              <Link href={`/shop/${place.division.id}`} className="inline-block py-1 hover:underline">
                {place.division.name}
              </Link>
            </li>
            <li aria-hidden>
              <ChevronRight className="size-3.5" />
            </li>
            <li>
              <Link
                href={`/shop/${place.division.id}#${place.category.anchor}`}
                className="inline-block py-1 hover:underline"
              >
                {place.category.name}
              </Link>
            </li>
          </ol>
        </nav>
      )}

      {/* Phones: title, option panel, then details. Desktop: option panel in its own column. */}
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_28rem] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-0">
        <div className="lg:col-start-1">
          <h1 className="max-w-[24ch] text-3xl leading-tight font-bold font-plate sm:text-4xl">{p.name}</h1>
          <p className="mt-4 max-w-[62ch] text-lg leading-relaxed text-housing-700">{p.description}</p>
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <Suspense fallback={<OptionPanel {...panel} />}>
            <OptionPanelWithParams {...panel} />
          </Suspense>
        </div>

        <div className="lg:col-start-1">
          <dl className="grid max-w-2xl gap-6 sm:grid-cols-2 lg:mt-8">
            <div className={p.fits.length === 0 ? "sm:col-span-2" : undefined}>
              <dt className="font-semibold">Replace</dt>
              <dd className="mt-1 text-housing-700">
                {p.slug === "hood-baffle-grease-filter"
                  ? "When bent or worn. Wash them in between."
                  : isEquipmentFilter(p.category)
                    ? `${intervalLabel(p.ratedDays)}, our suggested interval. Your equipment's manual comes first.`
                    : `${intervalLabel(p.ratedDays)}, our suggested interval. On scheduled service you can change the interval any time.`}
              </dd>
            </div>
            {p.fits.length > 0 && (
              <div>
                <dt className="font-semibold">Fits</dt>
                <dd className="mt-1 text-housing-700">
                  <ul className="space-y-0.5">
                    {p.fits.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            )}
            {p.partNumbers.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="font-semibold">Replaces part numbers</dt>
                <dd className="mt-2">
                  <ul className="flex flex-wrap gap-1.5">
                    {p.partNumbers.map((n) => (
                      <li key={n} className="rounded-field bg-media-deep px-2 py-0.5 font-condensed tabular-nums">
                        {n}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-sm text-housing-500">
                    Check the number on the filter you have now. Compatible filters are not made by the appliance maker.
                  </p>
                </dd>
              </div>
            )}
            {p.certifications.length > 0 && (
              <div className="sm:col-span-2">
                <dt className="font-semibold">Certified to</dt>
                <dd className="mt-1 text-housing-700">{p.certifications.join(", ")}</dd>
              </div>
            )}
          </dl>

          {!isEquipmentFilter(p.category) && (
            <section
              aria-labelledby="sub-title"
              className="mt-10 max-w-2xl rounded-panel border border-line bg-white p-5 sm:p-6"
            >
              <h2 id="sub-title" className="text-lg font-bold font-plate">
                On scheduled service
              </h2>
              <p className="mt-2 leading-relaxed text-housing-700">
                We bring the next filter when it&apos;s due, install it and take the old one away. Skip or pause it from
                My filters, or email us to move a visit. Offered {SERVICE_AREA_TEXT}.
              </p>
              <Link
                href="/pricing#homes"
                className="mt-3 inline-block font-semibold text-clearwater-600 hover:underline"
              >
                Compare home plans
              </Link>
              <OutsideArea className="mt-5 border-t border-line pt-4" />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
