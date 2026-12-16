import Link from "next/link";
import { Droplets, Factory, Wind } from "lucide-react";
import { PleatCartridge, PleatMeter } from "@/components/brand/pleat-cartridge";
import { FindForm } from "@/components/layout/find-form";

const LOOKUPS = [
  { title: "By appliance model", example: "WRS325SDHZ", body: "The model number is on a sticker inside the fridge or on the side of the water system." },
  { title: "By filter size", example: "20 × 25 × 1", body: "Printed on the frame of the air filter you have now. Use the nominal size." },
  { title: "By part number", example: "EDR1RXD1", body: "Any manufacturer or cross-reference number on the old cartridge works." },
];

const HOMES = [
  { name: "Refrigerator water", detail: "Replace every 6 months", icon: Droplets },
  { name: "Under-sink and reverse osmosis", detail: "6 to 24 months by stage", icon: Droplets },
  { name: "Whole-house sediment and carbon", detail: "3 to 12 months", icon: Droplets },
  { name: "Shower and pitcher", detail: "2 to 6 months", icon: Droplets },
  { name: "Furnace and AC", detail: "MERV 8 to 13, every 1 to 6 months", icon: Wind },
  { name: "Air purifier", detail: "HEPA and carbon, 6 to 12 months", icon: Wind },
];

const BUSINESS: { spec: string; value: string }[] = [
  { spec: "Commercial water", value: "Ice machines, coffee and beverage, boiler feed" },
  { spec: "Process cartridges", value: "1 to 100 µm, 10 to 40 in, pleated, melt-blown and bag" },
  { spec: "HVAC", value: "Panels, pockets and V-banks, MERV 8 to 16, HEPA" },
  { spec: "Dust collection", value: "Cartridges and bags for common collectors" },
  { spec: "Accounts", value: "Multiple sites, purchase orders, net-30 invoicing" },
];

const STEPS = [
  { title: "Add your equipment", body: "Search by model, size or part number. Each filter is saved to the room or site it serves." },
  { title: "We set the interval", body: "Starting from the manufacturer's rating. Change it any time if your water or air is harder on filters." },
  { title: "Filters arrive a week early", body: "So the new one is on the shelf before the old one is spent. We email three days before each shipment." },
  { title: "Skip, move or pause", body: "From the subscription hub, per filter. No calls, no cancellation fees." },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <h1 className="font-plate max-w-[18ch] text-4xl leading-[1.05] font-bold sm:text-5xl lg:text-6xl">
              Filters that arrive before you need them.
            </h1>
            <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-housing-700">
              Water and air filters for homes and facilities, matched to your equipment and shipped on your replacement schedule.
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
              <span className="text-right text-sm text-housing-500">Ships March 7</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <section aria-labelledby="lookup-title" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h2 id="lookup-title" className="font-plate text-2xl font-bold sm:text-3xl">
          Three ways to find the right filter
        </h2>
        <div className="mt-8 grid gap-8 md:grid-cols-3">
          {LOOKUPS.map((l) => (
            <div key={l.title} className="border-t-2 border-housing pt-4">
              <h3 className="font-semibold">{l.title}</h3>
              <p className="font-condensed mt-3 text-3xl font-semibold text-clearwater">{l.example}</p>
              <p className="mt-3 max-w-[40ch] text-sm leading-6 text-housing-500">{l.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="homes" aria-labelledby="homes-title" className="scroll-mt-20 border-t border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1fr_2fr]">
          <div>
            <h2 id="homes-title" className="font-plate text-2xl font-bold sm:text-3xl">
              For homes
            </h2>
            <p className="mt-3 max-w-[40ch] text-housing-500">
              Every filter in the house on one schedule, from the fridge to the furnace.
            </p>
          </div>
          <ul className="grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-2">
            {HOMES.map(({ name, detail, icon: Icon }) => (
              <li key={name} className="flex items-start gap-3 bg-white p-5">
                <Icon className="mt-0.5 size-5 shrink-0 text-clearwater" aria-hidden />
                <div>
                  <p className="font-semibold">{name}</p>
                  <p className="mt-1 text-sm text-housing-500">{detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="business" aria-labelledby="business-title" className="scroll-mt-16 bg-housing text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <Factory className="size-8 text-[#3fbcb6]" aria-hidden />
            <h2 id="business-title" className="font-plate mt-4 text-2xl font-bold sm:text-3xl">
              For business and industry
            </h2>
            <p className="mt-3 max-w-[44ch] text-white/70">
              Restaurants, offices, plants and property managers. Set a change-out schedule per site and per unit, and
              we ship the right quantity to the right dock.
            </p>
          </div>
          {/* Styled after an equipment rating plate. */}
          <dl className="rounded-panel border border-white/25 p-1">
            <div className="rounded-[7px] border border-white/15">
              {BUSINESS.map((row, i) => (
                <div key={row.spec} className={`grid gap-1 px-5 py-4 sm:grid-cols-[11rem_1fr] ${i ? "border-t border-white/15" : ""}`}>
                  <dt className="font-condensed text-sm font-semibold text-white/60">{row.spec}</dt>
                  <dd className="font-medium">{row.value}</dd>
                </div>
              ))}
            </div>
          </dl>
        </div>
      </section>

      <section id="subscriptions" aria-labelledby="subs-title" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-16 sm:px-6">
        <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 id="subs-title" className="font-plate text-2xl font-bold sm:text-3xl">
              How a filter subscription works
            </h2>
            <ol className="mt-8 space-y-7">
              {STEPS.map((s, i) => (
                <li key={s.title} className="grid grid-cols-[2.5rem_1fr] gap-4">
                  <span className="font-plate grid size-10 place-items-center rounded-full border-2 border-housing text-sm font-bold" aria-hidden>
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

          <aside className="self-start rounded-panel border border-line bg-white p-5 shadow-lift" aria-label="Subscription hub preview">
            <p className="font-semibold">Your filters at 41 Alder Lane</p>
            <ul className="mt-4 space-y-5">
              {[
                { name: "Kitchen refrigerator", used: 0.82, note: "Ships March 7", due: true },
                { name: "Under-sink carbon stage", used: 0.35, note: "Ships July 2", due: false },
                { name: "Furnace, 20 × 25 × 1 MERV 11", used: 0.55, note: "Ships April 18", due: false },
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
            <Link href="/account/subscriptions" className="btn btn-ink mt-6 w-full">
              Open the subscription hub
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}
