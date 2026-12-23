import Link from "next/link";
import { Check, Factory } from "lucide-react";
import { PleatCartridge, PleatMeter } from "@/components/brand/pleat-cartridge";
import { HomePlans } from "@/components/home/home-plans";
import { OutsideArea } from "@/components/layout/outside-area";
import { FindForm } from "@/components/layout/find-form";
import { DIVISION_ICON } from "@/components/layout/division-icon";
import { DIVISIONS, type DivisionId } from "@/lib/catalog/divisions";
import { formatCents } from "@/lib/money";
import { INDUSTRIAL_SERVICE } from "@/lib/subscriptions/plans";
import { INDUSTRIAL_TIERS } from "@/lib/subscriptions/visits";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";

const LOOKUPS = [
  {
    title: "By appliance model",
    example: "WRS325SDHZ",
    body: "The model number is on a sticker inside the fridge or on the side of the water system.",
  },
  {
    title: "By filter size",
    example: "20 × 25 × 1",
    body: "Printed on the frame of the air filter you have now. Use the nominal size.",
  },
  {
    title: "By part number",
    example: "EDR1RXD1",
    body: "Any manufacturer or cross-reference number on the old cartridge works.",
  },
];

/** The product families in each division, as summarized on the home page. */
const DIVISION_LINES: Record<DivisionId, { name: string; detail: string }[]> = {
  air: [
    { name: "Furnace and AC filters", detail: "57 sizes, 1 to 5 in deep, MERV 8, 11 and 13" },
    { name: "Commercial HVAC panels", detail: "2 and 4 in pleated panels for rooftop units and air handlers" },
    { name: "Air purifier filters", detail: "HEPA and carbon sets for Levoit, Coway, Honeywell, Winix and Blueair" },
  ],
  water: [
    { name: "Refrigerator water filters", detail: "23 part numbers for Whirlpool, GE, Samsung, LG and Frigidaire" },
    {
      name: "Whole-house sediment and carbon",
      detail: "Big Blue 10 and 20 in: spun, pleated, string-wound, carbon block, catalytic",
    },
    {
      name: "Reverse osmosis replacement kits",
      detail: "3, 4 and 5-stage kits, complete kits with 50 to 100 GPD membranes",
    },
    {
      name: "Under-sink, shower and pitcher",
      detail: "Sediment and carbon cartridges, shower cartridges, pitcher 3-packs",
    },
    { name: "Commercial food service", detail: "Ice machine, coffee and steam oven cartridges, hood grease filters" },
  ],
  industrial: [
    { name: "Hydraulic filters", detail: "Spin-on elements, 10 and 25 µm" },
    { name: "Lube and compressor oil filters", detail: "Spin-on filters for compressors, generators and engines" },
    { name: "Dust collection", detail: "Pleated cartridges and polyester felt bags" },
    { name: "Process water cartridges", detail: "Sediment and carbon in 10 and 20 in Big Blue housings" },
  ],
};

const CAPABILITIES: { spec: string; value: string }[] = [
  { spec: "Sales", value: "Online and in person, on replacement subscriptions" },
  {
    spec: "Local service",
    value: "We bring, install and take away filters within 25 miles of Dayton or Springfield, Ohio",
  },
  { spec: "Subscriptions", value: "Base, Value and Best for homes, and Industrial service for business sites" },
  { spec: "Wholesale distribution", value: "Trade accounts for contractors, facilities and resellers. Opening soon" },
];

const KITCHEN = [
  { name: "Ice machines", detail: "Genuine Everpure i2000², i4000² and 7FC-S cartridges, every 6 months" },
  { name: "Coffee and espresso", detail: "Scale-control cartridges sized to daily volume" },
  { name: "Combi and steam ovens", detail: "Scale-reduction cartridges that protect steam generators" },
  { name: "Exhaust hoods", detail: "Stainless baffle grease filters in 8 sizes, sold in 6-packs" },
];

const STEPS = [
  {
    title: "Add your equipment",
    body: "Search by model, size or part number. Each filter is saved to the room or site it serves.",
  },
  {
    title: "We set the interval",
    body: "Starting from the manufacturer's rating. Change it any time if your water or air is harder on filters.",
  },
  {
    title: "Check your next visit",
    body: "Check the next due date in My filters. You can adjust it when your needs change.",
  },
  {
    title: "Skip, move, pause or change plan",
    body: "From the subscription hub, per filter: choose Base, Value or Best. No cancellation fees.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <h1 className="filtronix-tagline">
              The right filter. <span>At the right time.</span> Without hassle.
            </h1>
            <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-housing-700">
              Shop air, water and industrial filters online and in person. We bring them, install them and take the old
              ones away near Dayton and Springfield, Ohio.
            </p>
            <div className="mt-8 max-w-xl">
              <FindForm />
            </div>
          </div>

          <figure className="rounded-panel border border-line bg-white p-5 shadow-lift sm:p-7">
            <PleatCartridge used={0.82} animate className="w-full" />
            <figcaption className="mt-5 grid grid-cols-[1fr_auto] items-end gap-x-6 gap-y-1">
              <span className="font-semibold">Kitchen refrigerator filter</span>
              <span className="text-right text-sm font-semibold text-sediment-700">Replace by March 14</span>
              <span className="text-sm text-housing-500">Installed September 14, rated for 6 months</span>
              <span className="text-right text-sm text-housing-500">Visit March 7</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section aria-labelledby="lookup-title" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h2 id="lookup-title" className="text-2xl font-bold font-plate sm:text-3xl">
          Three ways to find the right filter
        </h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {LOOKUPS.map((l) => (
            <div key={l.title} className="border-t-2 border-housing pt-4">
              <h3 className="font-semibold">{l.title}</h3>
              <p className="mt-3 text-3xl font-semibold text-clearwater font-condensed">{l.example}</p>
              <p className="mt-3 max-w-[40ch] text-sm leading-6 text-housing-500">{l.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="divisions-title" className="mx-auto max-w-7xl scroll-mt-20 px-4 pb-16 sm:px-6">
        <h2 id="divisions-title" className="text-2xl font-bold font-plate sm:text-3xl">
          One supplier for all your filtration
        </h2>
        {/* A supply manifold: one line in, three branches out. Decorative; hidden below lg. */}
        <svg viewBox="0 0 1200 56" preserveAspectRatio="none" className="mt-8 hidden h-14 w-full lg:block" aria-hidden>
          <path
            d="M600 0 V20 M200 56 V20 H1000 V56 M600 20 V56"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            vectorEffect="non-scaling-stroke"
            className="text-housing-500"
          />
        </svg>
        <div className="mt-6 grid gap-px overflow-hidden rounded-panel border border-line bg-line lg:mt-0 lg:grid-cols-3">
          {DIVISIONS.map(({ id, name, summary }) => {
            const Icon = DIVISION_ICON[id];
            return (
              <section
                key={id}
                id={id}
                aria-labelledby={`${id}-title`}
                className="flex scroll-mt-20 flex-col bg-white p-6 sm:p-7"
              >
                <Icon className="size-7 text-clearwater" aria-hidden />
                <h3 id={`${id}-title`} className="mt-4 text-2xl font-bold font-plate">
                  {name}
                </h3>
                <p className="text-housing-500">{summary}</p>
                <ul className="mt-6 mb-7 space-y-4 border-t border-line pt-5">
                  {DIVISION_LINES[id].map((l) => (
                    <li key={l.name}>
                      <p className="font-semibold">{l.name}</p>
                      <p className="mt-0.5 text-sm text-housing-500">{l.detail}</p>
                    </li>
                  ))}
                </ul>
                <Link href={`/shop/${id}`} className="mt-auto btn w-full btn-outline">
                  Shop {name.toLowerCase()} filters
                </Link>
              </section>
            );
          })}
        </div>
      </section>

      <section id="business" aria-labelledby="business-title" className="scroll-mt-16 bg-housing text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <Factory className="size-8 text-[#3fbcb6]" aria-hidden />
            <h2 id="business-title" className="mt-4 text-2xl font-bold font-plate sm:text-3xl">
              Your filtration supply company
            </h2>
            <p className="mt-3 max-w-[44ch] text-white/70">
              Homes, restaurants, offices and plants buy from one place, on one schedule, with local people who come out
              and do the change-out.
            </p>
          </div>
          {/* Styled after an equipment rating plate. */}
          <dl className="rounded-panel border border-white/25 p-1">
            <div className="rounded-[7px] border border-white/15">
              {CAPABILITIES.map((row, i) => (
                <div
                  key={row.spec}
                  className={`grid gap-1 px-5 py-4 sm:grid-cols-[13rem_1fr] ${i ? "border-t border-white/15" : ""}`}
                >
                  <dt className="text-sm font-semibold text-white/60 font-condensed">{row.spec}</dt>
                  <dd className="font-medium">{row.value}</dd>
                </div>
              ))}
            </div>
          </dl>
        </div>
      </section>

      <section id="foodservice" aria-labelledby="food-title" className="scroll-mt-20 border-b border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.5fr]">
          <div>
            <h2 id="food-title" className="text-2xl font-bold font-plate sm:text-3xl">
              Commercial food service
            </h2>
            <p className="mt-3 max-w-[46ch] text-housing-500">
              Every filter in the kitchen on one subscription, from the ice machine to the hood. Around Dayton and
              Springfield, put the whole restaurant on Industrial service and our technicians do every change-out, with
              a service log for your inspections.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href="/account/register" className="btn btn-primary">
                Set up your kitchen
              </Link>
              <Link href="#industrial-service" className="btn btn-outline">
                About Industrial service
              </Link>
            </div>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2">
            {KITCHEN.map((k) => (
              <li key={k.name} className="bg-white p-5">
                <p className="font-semibold">{k.name}</p>
                <p className="mt-1 text-sm text-housing-500">{k.detail}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        id="subscriptions"
        aria-labelledby="subs-title"
        className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6"
      >
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 id="subs-title" className="text-2xl font-bold font-plate sm:text-3xl">
              How a filter subscription works
            </h2>
            <ol className="mt-8 space-y-7">
              {STEPS.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[2.5rem_1fr] gap-4">
                  <span
                    className="grid size-10 place-items-center rounded-full border-2 border-housing text-sm font-bold font-plate"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <div>
                    <h3 className="font-semibold">{s.title}</h3>
                    <p className="mt-1 max-w-[52ch] text-housing-500">{s.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <aside
            className="self-start rounded-panel border border-line bg-white p-5 shadow-lift"
            aria-label="Subscription hub preview"
          >
            <p className="font-semibold">Your filters at 41 Alder Lane</p>
            <ul className="mt-4 space-y-5">
              {[
                { name: "Kitchen refrigerator", used: 0.82, note: "Visit March 7", due: true },
                { name: "Under-sink carbon stage", used: 0.35, note: "Visit July 2", due: false },
                { name: "Furnace, 20 × 25 × 1 MERV 11", used: 0.55, note: "Visit April 18", due: false },
              ].map((f) => (
                <li key={f.name}>
                  <div className="mb-2 flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-medium">{f.name}</span>
                    <span className={f.due ? "font-semibold text-sediment-700" : "text-housing-500"}>{f.note}</span>
                  </div>
                  <PleatMeter used={f.used} due={f.due} />
                </li>
              ))}
            </ul>
            <Link href="/subscriptions/sample" className="mt-6 btn w-full btn-ink">
              Try a sample subscription hub
            </Link>
          </aside>
        </div>
      </section>

      <section id="plans" aria-labelledby="plans-title" className="border-t border-line bg-media-deep">
        <div className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6">
          <h2 id="plans-title" className="text-2xl font-bold font-plate sm:text-3xl">
            Plans for your home
          </h2>
          <p className="mt-3 max-w-[60ch] text-housing-500">
            Choose your MERV rating and how many filters you have. A higher rating costs more, a lower one costs less.
          </p>
          <HomePlans />
          <p className="mt-6 max-w-[70ch] text-sm text-housing-500">
            Base, Value and Best are offered {SERVICE_AREA_TEXT}.
          </p>
          <OutsideArea className="mt-4 max-w-[70ch]" />

          <section
            id="industrial-service"
            aria-labelledby="industrial-service-title"
            className="mt-12 grid scroll-mt-20 gap-8 rounded-panel border border-housing bg-white p-6 sm:p-8 lg:grid-cols-[1fr_1.3fr]"
          >
            <div>
              <h3 id="industrial-service-title" className="flex items-center gap-3 text-2xl font-bold font-plate">
                <Factory className="size-6 text-clearwater" aria-hidden />
                Industrial service
              </h3>
              <p className="mt-2 text-housing-500">
                For restaurants, offices, plants and property managers: one visit every three months covers the air
                filters and the labor.
              </p>
              <dl className="mt-5 divide-y divide-line border-y border-line">
                {INDUSTRIAL_TIERS.map((t) => (
                  <div key={t.name} className="flex items-baseline justify-between gap-4 py-2.5">
                    <dt>
                      <span className="font-semibold">{t.name}</span>
                      <span className="text-sm text-housing-500">, up to {t.upTo} air filters</span>
                    </dt>
                    <dd className="font-bold font-plate tabular-nums">{formatCents(t.visitCents)}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-sm text-housing-500">
                Per visit, plus sales tax where it applies. Other ratings, thicker filters and sites over{" "}
                {INDUSTRIAL_SERVICE.maxFilters} filters are quoted.
              </p>
            </div>
            <ul className="space-y-2 self-center text-sm">
              {INDUSTRIAL_SERVICE.includes.map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-clearwater" aria-hidden />
                  {item}
                </li>
              ))}
              <li className="pt-2 text-housing-500">Business sites {SERVICE_AREA_TEXT}.</li>
            </ul>
          </section>
        </div>
      </section>
    </>
  );
}
