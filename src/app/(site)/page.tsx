import type { Metadata } from "next";
import Link from "next/link";
import { FilterWatchChart } from "@/components/home/filter-watch-chart";
import { VisitRecord } from "@/components/home/visit-record";
import { FindForm } from "@/components/layout/find-form";
import { OpeningNote } from "@/components/layout/opening-note";
import { JsonLd, organization, website } from "@/components/seo/json-ld";
import { BRAND, PHILOSOPHY, VALUES } from "@/lib/brand";
import { formatCents } from "@/lib/money";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import { SERVICE_GROUPS } from "@/lib/services";
import { BASE_VISIT_CENTS, INDUSTRIAL_TIERS, VISIT_PRICE_CENTS } from "@/lib/subscriptions/visits";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const dollars = (cents: number) => formatCents(cents).replace(".00", "");

const PLACES = [
  {
    id: "homes",
    name: "Homes",
    body: "Furnace and AC filters changed every three months. Refrigerator filters can be added to the same visit.",
    price: `From ${dollars(BASE_VISIT_CENTS[8])} a visit`,
  },
  {
    id: "hospitality",
    name: "Hotels and restaurants",
    body: "Guest room, public area and restaurant filters changed around your guests. Kitchen cooler coils can be added.",
    price: `Hotels by written quote, restaurants from ${dollars(INDUSTRIAL_TIERS[0].visitCents)} a visit`,
  },
  {
    id: "industrial",
    name: "Industrial sites",
    body: "Air handler filters changed in one visit, with a dated service log for your records.",
    price: `From ${dollars(INDUSTRIAL_TIERS[0].visitCents)} a visit`,
  },
] as const;

const VISIT = [
  {
    title: "We confirm the day",
    body: "One of the owners writes to you before each visit. You always know who is coming.",
  },
  {
    title: "We arrive ready",
    body: "Every filter in the right size, with shoe covers and a cloth for the floor.",
  },
  {
    title: "We change and check",
    body: "We fit each filter the right way round and write the date on its frame.",
  },
  {
    title: "We leave it clean",
    body: "The grille is wiped down and the old filter leaves with us.",
  },
];

const WATCH = [
  "We will own the sensors, fit them and look after them.",
  "They will use their own cell connection, not your network.",
  "You will get a monthly report in plain words.",
];

const LOOKUPS = [
  { title: "Appliance model", example: "WRS325SDHZ", body: "On a sticker inside the fridge or on the water system." },
  { title: "Filter size", example: "20 × 25 × 1", body: "Printed on the frame of the filter you have now." },
  { title: "Part number", example: "EDR1RXD1", body: "Printed on the old cartridge." },
];

const HOME_TIERS = [
  { name: "Essential", covers: "One filter a visit", cents: BASE_VISIT_CENTS[8] },
  { name: "Signature", covers: "Up to two filters", cents: VISIT_PRICE_CENTS.good[8] },
  { name: "Reserve", covers: "Up to four filters", cents: VISIT_PRICE_CENTS.best[8] },
];

export default function HomePage() {
  return (
    <>
      <JsonLd data={{ "@graph": [organization(), website()] }} />

      <section className="border-b border-line">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
          <div>
            <h1 className="font-display text-[clamp(2.2rem,7.2vw,4.75rem)] leading-[1.04] tracking-[-0.015em]">
              <span className="block">The right filter.</span> <span className="block">At the right time.</span>{" "}
              <span className="block">Without hassle.</span>
            </h1>
            <p className="mt-6 max-w-[52ch] text-lg leading-relaxed text-housing-700">
              {BRAND} looks after the air and water filters in homes, hotels, restaurants and plants. The owners do
              every visit themselves: we bring the filters, fit them and take the old ones away.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/request" className="btn btn-primary">
                Request service
              </Link>
              <Link href="/pricing" className="btn btn-outline">
                See pricing
              </Link>
            </div>
            <p className="mt-5 text-sm text-housing-500">We visit addresses {SERVICE_AREA_TEXT}.</p>
            <OpeningNote className="mt-2" />
          </div>
          <VisitRecord />
        </div>
      </section>

      <section id="business" aria-labelledby="places-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24">
        <h2 id="places-title" className="max-w-[20ch] text-3xl font-plate sm:text-5xl">
          Three kinds of place, looked after the same way
        </h2>
        <div className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-line">
          {PLACES.map((p) => (
            <section
              key={p.id}
              aria-labelledby={`${p.id}-title`}
              className="flex flex-col border-t border-line pt-6 lg:border-t-0 lg:px-8 lg:pt-0 lg:first:pl-0 lg:last:pr-0"
            >
              <h3 id={`${p.id}-title`} className="font-display text-2xl">
                {p.name}
              </h3>
              <p className="mt-3 max-w-[46ch] leading-relaxed text-housing-700">{p.body}</p>
              <p className="mt-5 font-semibold">{p.price}</p>
              <Link
                href={`/services#${p.id}`}
                className="mt-2 self-start py-1 font-semibold text-clearwater-600 underline underline-offset-4"
              >
                {p.name === "Homes" ? "Services for homes" : `Services for ${p.name.toLowerCase()}`}
              </Link>
            </section>
          ))}
        </div>
      </section>

      <section id="subscriptions" aria-labelledby="visit-title" className="bg-housing text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24">
          <h2 id="visit-title" className="text-3xl font-plate sm:text-5xl">
            What happens on a visit
          </h2>
          <ol className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-4">
            {VISIT.map((s, i) => (
              <li key={s.title} className="border-t border-white/25 pt-5">
                <span className="font-display text-2xl text-clearwater-300" aria-hidden>
                  {i + 1}
                </span>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 leading-relaxed text-white/75">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-12 max-w-[62ch] text-white/75">
            Visits repeat every three months. You can skip, move or pause one, and there is no cancellation fee.{" "}
            <Link href="/subscriptions/sample" className="font-semibold text-white underline underline-offset-4">
              Try a sample account
            </Link>
          </p>
        </div>
      </section>

      <section id="filter-watch" aria-labelledby="watch-title" className="scroll-mt-16 border-b border-line bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1fr_1.1fr] lg:gap-20">
          <div>
            <h2 id="watch-title" className="max-w-[16ch] text-3xl font-plate sm:text-5xl">
              Filter Watch will tell us when to come early
            </h2>
            <p className="mt-5 max-w-[52ch] leading-relaxed text-housing-700">
              Filters don&apos;t load up on a schedule. A small sensor on a larger air handler reads the pressure across
              the filter and sends us a message when it passes the point the filter&apos;s maker sets. This is planned,
              not running yet: we test the sensors first, then start with one plant.
            </p>
            <ul className="mt-6 max-w-[52ch] border-b border-line">
              {WATCH.map((w) => (
                <li key={w} className="border-t border-line py-3">
                  {w}
                </li>
              ))}
            </ul>
            <Link href="/request?service=filter-watch" className="mt-7 btn btn-outline">
              Ask about Filter Watch
            </Link>
          </div>
          <FilterWatchChart />
        </div>
      </section>

      <section aria-labelledby="directory-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24">
        <div className="grid gap-12 lg:grid-cols-[1fr_1.7fr]">
          <div>
            <h2 id="directory-title" className="text-3xl font-plate sm:text-5xl">
              Directory of services
            </h2>
            <p className="mt-4 max-w-[42ch] leading-relaxed text-housing-700">
              Filter changes come first. Around them we offer the work that tends to be nobody&apos;s job.
            </p>
            <Link href="/services" className="mt-6 btn btn-outline">
              Read about every service
            </Link>
          </div>
          <div className="space-y-10">
            {SERVICE_GROUPS.map((g) => (
              <div key={g.id}>
                <h3 className="font-display text-xl text-housing-500">{g.name}</h3>
                <ul className="mt-2 border-b border-line">
                  {g.services
                    .filter((s) => s.featured)
                    .map((s) => (
                      <li key={s.id} className="border-t border-line">
                        <Link
                          href={`/services#${s.id}`}
                          className="grid gap-x-6 gap-y-1 py-3.5 hover:bg-white sm:grid-cols-[14rem_1fr]"
                        >
                          <span>
                            <span className="font-semibold">{s.name}</span>
                            {s.offer === "planned" && (
                              <span className="block text-sm text-housing-500">Planned, not started yet</span>
                            )}
                          </span>
                          <span className="text-housing-500">{s.summary}</span>
                        </Link>
                      </li>
                    ))}
                </ul>
                <Link
                  href={`/services#${g.id}`}
                  className="mt-2 inline-block py-1 font-semibold text-clearwater-600 underline underline-offset-4"
                >
                  All services for {g.name.toLowerCase()}
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="plans" aria-labelledby="plans-title" className="border-t border-line bg-media-deep">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 id="plans-title" className="text-3xl font-plate sm:text-5xl">
              Prices for one visit
            </h2>
            <Link href="/pricing" className="btn btn-outline">
              All prices and options
            </Link>
          </div>
          <div className="mt-10 grid gap-x-16 gap-y-10 lg:grid-cols-2">
            <PriceList
              title="Homes"
              note={`With MERV 8 filters. A one-time setup fee applies.`}
              rows={HOME_TIERS.map((t) => ({ name: t.name, detail: t.covers, price: dollars(t.cents) }))}
            />
            <div id="industrial-service" className="scroll-mt-20">
              <PriceList
                title="Industrial service"
                note="For offices, restaurants and plants, with 2-inch MERV 8 filters."
                rows={INDUSTRIAL_TIERS.map((t) => ({
                  name: t.name,
                  detail: `Up to ${t.upTo} air filters`,
                  price: dollars(t.visitCents),
                }))}
              />
            </div>
          </div>
          <p className="mt-8 text-sm text-housing-700">
            Filters and labor included, sales tax added. Hotels, apartments and larger sites get a written quote.
          </p>
        </div>
      </section>

      <section id="values" aria-labelledby="values-title" className="scroll-mt-16 border-b border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1fr_1.7fr]">
          <div>
            <h2 id="values-title" className="text-3xl font-plate sm:text-5xl">
              What we stand for
            </h2>
            <p className="mt-4 max-w-[36ch] text-lg leading-relaxed text-housing-700">{PHILOSOPHY}</p>
          </div>
          <dl className="grid gap-x-10 self-start border-b border-line sm:grid-cols-2">
            {VALUES.map((v) => (
              <div key={v.name} className="border-t border-line py-5">
                <dt className="font-display text-2xl">{v.name}</dt>
                <dd className="mt-1 text-housing-700">{v.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="lookup-title" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-24">
        <h2 id="lookup-title" className="text-3xl font-plate sm:text-5xl">
          Find the filter you have
        </h2>
        <div className="mt-8 max-w-2xl">
          <FindForm />
        </div>
        <dl className="mt-10 grid gap-8 md:grid-cols-3">
          {LOOKUPS.map((l) => (
            <div key={l.title}>
              <dt className="font-semibold">{l.title}</dt>
              <dd>
                <span className="mt-1 block text-2xl font-semibold text-clearwater font-condensed">{l.example}</span>
                <span className="mt-1 block text-sm text-housing-500">{l.body}</span>
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-10">
          Or browse{" "}
          {(
            [
              ["air", "/shop/air"],
              ["water and kitchen", "/shop/water"],
              ["industrial", "/shop/industrial"],
            ] as const
          ).map(([label, href], i) => (
            <span key={href}>
              {i > 0 && (i === 2 ? " and " : ", ")}
              <Link href={href} className="font-semibold text-clearwater-600 underline underline-offset-4">
                {label}
              </Link>
            </span>
          ))}{" "}
          filters.
        </p>
      </section>
    </>
  );
}

function PriceList({
  title,
  note,
  rows,
}: {
  title: string;
  note: string;
  rows: { name: string; detail: string; price: string }[];
}) {
  return (
    <div>
      <h3 className="font-display text-2xl">{title}</h3>
      <p className="mt-1 text-sm text-housing-700">{note}</p>
      <dl className="mt-4 border-b border-housing/20">
        {rows.map((r) => (
          <div key={r.name} className="flex items-baseline justify-between gap-4 border-t border-housing/20 py-3.5">
            <dt>
              <span className="font-semibold">{r.name}</span>
              <span className="block text-sm text-housing-700 sm:ml-3 sm:inline">{r.detail}</span>
            </dt>
            <dd className="text-xl font-bold font-plate tabular-nums">{r.price}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
