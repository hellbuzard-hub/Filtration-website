import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import { HomePlans } from "@/components/home/home-plans";
import { OpeningNote } from "@/components/layout/opening-note";
import { OutsideArea } from "@/components/layout/outside-area";
import { absolute, AREA_SERVED, breadcrumbs, JsonLd, organization } from "@/components/seo/json-ld";
import { formatCents } from "@/lib/money";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import { signUpUrl } from "@/lib/subscriptions/add-filter";
import { INDUSTRIAL_SERVICE } from "@/lib/subscriptions/plans";
import { BASE_VISIT_CENTS, INDUSTRIAL_TIERS, VISIT_PRICE_CENTS } from "@/lib/subscriptions/visits";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Prices for filter visits to homes and industrial sites near Dayton and Springfield, Ohio, with filters and labor included. Hotels and apartments get a written quote.",
  alternates: { canonical: "/pricing" },
};

const HOTEL_TIERS: { name: string; summary: string; planned?: true; includes: string[] }[] = [
  {
    name: "Signature",
    summary: "We change the filters, room by room.",
    includes: [
      "Paper filters changed, washable ones cleaned the way their maker allows",
      "Work planned from your vacant-room list",
      "Old filters hauled away",
      "A dated list of every door: done, or skipped and why",
      "A walk with your manager before we leave",
    ],
  },
  {
    name: "Reserve",
    summary: "We also keep the paperwork.",
    includes: [
      "Everything in Signature",
      "Photos with each record",
      "Spare filters kept with you",
      "A year-end report",
    ],
  },
  {
    name: "Full Care",
    planned: true,
    summary: "We do the dusty machines too.",
    includes: [
      "Everything in Reserve",
      "Room side of the heating and cooling units, some of the rooms each visit",
      "Coils on kitchen coolers that unplug",
      "Lint around the laundry dryers",
    ],
  },
];

const RESPONSE = [
  { level: "Scheduled visits", who: "Every plan", how: "Every three months. We confirm the day with you first." },
  {
    level: "Next business day",
    who: "Business sites",
    how: "For something that can't wait for the next visit. By consultation, and agreed in writing.",
  },
  {
    level: "24 hours or 4 hours",
    who: "Business sites",
    how: "Not offered yet. Tell us if you need it, and we say what we can do.",
  },
];

const offer = (name: string, cents: number) => ({
  "@type": "Offer",
  name,
  price: (cents / 100).toFixed(2),
  priceCurrency: "USD",
  areaServed: AREA_SERVED,
  offeredBy: { "@id": absolute("/#organization") },
});

export default function PricingPage() {
  return (
    <>
      <JsonLd
        data={{
          "@graph": [
            organization(),
            breadcrumbs([
              ["Home", "/"],
              ["Pricing", "/pricing"],
            ]),
            {
              "@type": "OfferCatalog",
              name: "Filter visits",
              itemListElement: [
                offer("Essential home visit, one MERV 8 filter", BASE_VISIT_CENTS[8]),
                offer("Signature home visit, up to two MERV 8 filters", VISIT_PRICE_CENTS.good[8]),
                offer("Reserve home visit, up to four MERV 8 filters", VISIT_PRICE_CENTS.best[8]),
                ...INDUSTRIAL_TIERS.map((t) =>
                  offer(`Industrial service visit, ${t.name}, up to ${t.upTo} air filters`, t.visitCents),
                ),
              ],
            },
          ],
        }}
      />
      <div className="mx-auto max-w-7xl px-4 pt-12 pb-16 sm:px-6 md:pt-16">
        <h1 className="text-4xl font-plate sm:text-6xl">Pricing</h1>
        <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-housing-700">
          Homes and industrial sites have set prices, with the filters and our work included. Hotels, apartments and
          larger sites get a written quote. We visit addresses {SERVICE_AREA_TEXT}.
        </p>
        <OpeningNote className="mt-3" />
        <nav aria-label="On this page" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 font-semibold">
          {(
            [
              ["Homes", "#homes"],
              ["Hotels and apartments", "#hotels"],
              ["Industrial service", "#industrial-service"],
              ["Response times", "#response"],
            ] as const
          ).map(([label, href]) => (
            <Link key={href} href={href} className="py-1 text-clearwater-600 underline underline-offset-4">
              {label}
            </Link>
          ))}
        </nav>
      </div>

      <section id="homes" aria-labelledby="homes-title" className="scroll-mt-16 border-t border-line bg-media-deep">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="homes-title" className="text-3xl font-plate sm:text-4xl">
            Homes
          </h2>
          <p className="mt-3 max-w-[60ch] text-housing-700">
            Choose your MERV rating and how many filters you have. A higher rating catches finer particles and costs
            more.
          </p>
          <HomePlans />
          <OutsideArea className="mt-8 max-w-[70ch]" />
        </div>
      </section>

      <section id="hotels" aria-labelledby="hotels-title" className="scroll-mt-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 id="hotels-title" className="text-3xl font-plate sm:text-4xl">
                Hotels and apartments
              </h2>
              <p className="mt-3 max-w-[60ch] text-housing-700">
                Priced by the door, so a small inn doesn&apos;t pay for a large hotel. Tell us how many doors you have
                and we send a written quote.
              </p>
            </div>
            <Link href="/request?for=HOTEL" className="btn btn-primary">
              Request a quote
            </Link>
          </div>
          <div className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-line">
            {HOTEL_TIERS.map((t) => (
              <section key={t.name} className="border-t border-line pt-6 lg:border-t-0 lg:px-8 lg:pt-0 lg:first:pl-0">
                <h3 className="font-display text-2xl">{t.name}</h3>
                <p className="mt-1 text-housing-700">{t.summary}</p>
                {t.planned && <p className="mt-1 text-sm text-housing-500">Planned, not quoted yet</p>}
                <Ticks items={t.includes} />
              </section>
            ))}
          </div>
          <section
            aria-labelledby="trial-title"
            className="mt-12 grid gap-x-12 gap-y-6 rounded-panel bg-media-deep p-6 sm:p-8 lg:grid-cols-2"
          >
            <div>
              <h3 id="trial-title" className="font-display text-2xl">
                Start with a paid trial
              </h3>
              <p className="mt-2 max-w-[60ch] leading-relaxed text-housing-700">
                Try us on 5 to 10 easy-to-reach units at one property before you decide on regular visits. We look at
                the units with you, then agree the work and the price in writing.
              </p>
              <Link href="/request?service=paid-trial&for=HOTEL" className="mt-6 btn btn-outline">
                Ask about a trial
              </Link>
            </div>
            <Ticks
              items={[
                "Each unit's model and filter checked before we touch it",
                "A list of every unit: done, or skipped and why",
                "Afterwards we go through the time it took and what you thought",
                "Nothing carries on unless you want it to",
              ]}
            />
          </section>
          <p className="mt-10 max-w-[70ch] text-housing-700">
            Public area filters, kitchen cooler coils and laundry lint can be added to Signature or Reserve. Full Care
            is planned for hotels with up to 50 rooms, and we will take on one hotel at a time. We time the work in ten
            rooms before we quote it. For apartments we work from your unit list, and you tell the residents before we
            come. If you only want filters delivered, sorted by floor and labeled by room, ask us for that.{" "}
            <Link
              href="/services#hospitality"
              className="font-semibold text-clearwater-600 underline underline-offset-4"
            >
              See every hotel and restaurant service
            </Link>
          </p>
        </div>
      </section>

      <section
        id="industrial-service"
        aria-labelledby="industrial-title"
        className="scroll-mt-16 border-t border-line bg-media-deep"
      >
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 id="industrial-title" className="text-3xl font-plate sm:text-4xl">
              Industrial service
            </h2>
            <p className="mt-3 max-w-[56ch] text-housing-700">
              For plants, offices and restaurants. One visit every three months covers the air filters and the labor.
            </p>
            <dl className="mt-8 border-b border-housing/20">
              {INDUSTRIAL_TIERS.map((t) => (
                <div key={t.name} className="flex items-baseline justify-between gap-4 border-t border-housing/20 py-4">
                  <dt>
                    <span className="text-lg font-semibold">{t.name}</span>
                    <span className="block text-sm text-housing-700">Up to {t.upTo} air filters</span>
                  </dt>
                  <dd className="text-2xl font-bold font-plate tabular-nums">{formatCents(t.visitCents)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-housing-700">
              For each visit, plus sales tax where it applies. Other ratings, thicker filters and sites over{" "}
              {INDUSTRIAL_SERVICE.maxFilters} filters are quoted.
            </p>
          </div>
          <div className="self-start rounded-panel bg-white p-6 sm:p-8">
            <h3 className="font-semibold">Every visit includes</h3>
            <Ticks items={INDUSTRIAL_SERVICE.includes} />
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href={signUpUrl()} className="btn btn-primary">
                Set up a site
              </Link>
              <Link href="/request?for=PLANT" className="btn btn-outline">
                Ask for a quote
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section id="response" aria-labelledby="response-title" className="scroll-mt-16 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <h2 id="response-title" className="text-3xl font-plate sm:text-4xl">
            Response times
          </h2>
          <dl className="mt-8 border-b border-line">
            {RESPONSE.map((r) => (
              <div
                key={r.level}
                className="grid gap-x-8 gap-y-1 border-t border-line py-4 md:grid-cols-[14rem_10rem_1fr]"
              >
                <dt className="font-semibold">{r.level}</dt>
                <dd className="text-housing-500">{r.who}</dd>
                <dd className="max-w-[62ch] text-housing-700">{r.how}</dd>
              </div>
            ))}
          </dl>
          <Link href="/request" className="mt-8 btn btn-primary">
            Request service
          </Link>
        </div>
      </section>
    </>
  );
}

function Ticks({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-5 space-y-2.5">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <Check className="mt-1 size-4 shrink-0 text-clearwater" aria-hidden />
          {item}
        </li>
      ))}
    </ul>
  );
}
