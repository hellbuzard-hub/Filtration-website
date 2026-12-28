import type { Metadata } from "next";
import Link from "next/link";
import { OpeningNote } from "@/components/layout/opening-note";
import { breadcrumbs, JsonLd, organization, service } from "@/components/seo/json-ld";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import { PILLARS, SERVICE_GROUPS, STANDARD, type Service, type ServiceGroup } from "@/lib/services";

export const metadata: Metadata = {
  title: "Services",
  description:
    "What we do in homes, hotels, restaurants and plants near Dayton and Springfield, Ohio: each service step by step, how often and why it's needed.",
  alternates: { canonical: "/services" },
};

export default function ServicesPage() {
  return (
    <>
      <JsonLd
        data={{
          "@graph": [
            organization(),
            breadcrumbs([
              ["Home", "/"],
              ["Services", "/services"],
            ]),
            ...SERVICE_GROUPS.flatMap((g) =>
              g.services
                .filter((s) => s.offer !== "planned")
                .map((s) => service({ id: s.id, name: s.name, description: s.summary, audience: g.audience })),
            ),
          ],
        }}
      />
      <div className="mx-auto max-w-7xl px-4 pt-12 pb-14 sm:px-6 md:pt-16">
        <h1 className="text-4xl font-plate sm:text-6xl">Directory of services</h1>
        <p className="mt-5 max-w-[60ch] text-lg leading-relaxed text-housing-700">
          Everything here is done by the two people who own the company, at addresses {SERVICE_AREA_TEXT}.
        </p>
        <OpeningNote className="mt-3" />
        <nav aria-label="Services by kind of place" className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-3">
          {SERVICE_GROUPS.map((g) => (
            <div key={g.id}>
              <Link href={`#${g.id}`} className="font-display text-2xl underline-offset-4 hover:underline">
                {g.name}
              </Link>
              <ul className="mt-2 border-t border-line pt-2">
                {g.services.map((s) => (
                  <li key={s.id}>
                    <Link href={`#${s.id}`} className="block py-1 text-housing-700 underline-offset-4 hover:underline">
                      {s.name}
                      {s.offer === "planned" && <span className="text-sm text-housing-500"> (planned)</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <section aria-labelledby="pillars-title" className="bg-housing text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-20">
          <h2 id="pillars-title" className="max-w-[24ch] text-3xl font-plate sm:text-5xl">
            Three things that go beyond changing a filter
          </h2>
          <div className="mt-12 grid gap-10 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-white/20">
            {PILLARS.map((p) => (
              <section
                key={p.name}
                className="border-t border-white/20 pt-6 lg:border-t-0 lg:px-8 lg:pt-0 lg:first:pl-0 lg:last:pr-0"
              >
                <h3 className="font-display text-2xl">{p.name}</h3>
                <p className="mt-3 leading-relaxed text-white/80">{p.body}</p>
              </section>
            ))}
          </div>
        </div>
      </section>

      {SERVICE_GROUPS.map((g) => (
        <Group key={g.id} group={g} />
      ))}

      <section aria-labelledby="standard-title" className="border-t border-line bg-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-20 lg:grid-cols-[1fr_1.7fr]">
          <div>
            <h2 id="standard-title" className="text-3xl font-plate sm:text-4xl">
              What you can expect of us
            </h2>
            <p className="mt-4 max-w-[40ch] leading-relaxed text-housing-700">
              The same on every visit, whatever you pay for it.
            </p>
            <Link href="/request" className="mt-7 btn btn-primary">
              Request service
            </Link>
          </div>
          <ul className="grid gap-x-10 self-start border-b border-line sm:grid-cols-2">
            {STANDARD.map((s) => (
              <li key={s} className="border-t border-line py-4 leading-relaxed">
                {s}
              </li>
            ))}
          </ul>
        </div>
        <p className="mx-auto max-w-7xl px-4 pb-12 text-sm text-housing-500 sm:px-6">
          We quote makers&apos; own instructions to show how often a job is due. None of the companies named on this
          page sponsors us or works with us.
        </p>
      </section>
    </>
  );
}

function Group({ group: g }: { group: ServiceGroup }) {
  return (
    <section id={g.id} aria-labelledby={`${g.id}-title`} className="scroll-mt-16 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:py-20 lg:grid-cols-[1fr_1.7fr]">
        <div className="self-start lg:sticky lg:top-24">
          <h2 id={`${g.id}-title`} className="text-3xl font-plate sm:text-5xl">
            {g.name}
          </h2>
          <p className="mt-4 max-w-[42ch] leading-relaxed text-housing-700">{g.intro}</p>
        </div>
        <div className="border-b border-line">
          {g.services.map((s) => (
            <Entry key={s.id} service={s} />
          ))}
        </div>
      </div>
    </section>
  );
}

/** "Room unit care" reads as "room unit care" mid-sentence. Filter Watch is a name and keeps its capitals. */
const inSentence = (name: string) => (name.startsWith("Filter Watch") ? name : name[0].toLowerCase() + name.slice(1));

/** Straight to the prices for this kind of place. */
const planUrl = (id: string) => (id === "home-filters" ? "/pricing#homes" : "/pricing#industrial-service");

const OFFER = { plan: "Part of a plan", consultation: "By consultation", planned: "Planned, not started yet" };

function Entry({ service: s }: { service: Service }) {
  return (
    <article id={s.id} className="scroll-mt-20 border-t border-line py-9">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="text-xl font-semibold">{s.name}</h3>
        <p className="text-sm text-housing-500">{OFFER[s.offer]}</p>
      </div>
      <p className="mt-2 max-w-[62ch] leading-relaxed text-housing-700">{s.summary}</p>
      <div className="mt-5 grid gap-x-10 gap-y-6 md:grid-cols-[1.35fr_1fr]">
        <div>
          <h4 className="text-sm font-semibold">What we do</h4>
          <ol className="mt-2 list-decimal space-y-2 pl-5 leading-relaxed marker:text-housing-500">
            {s.steps.map((step) => (
              <li key={step} className="pl-1">
                {step}
              </li>
            ))}
          </ol>
        </div>
        <div>
          <h4 className="text-sm font-semibold">What you get</h4>
          <ul className="mt-2 space-y-2">
            {s.includes.map((i) => (
              <li key={i} className="flex gap-3">
                {/* One clean pleat, the brand's mark for work that is done. */}
                <svg viewBox="0 0 12 16" className="mt-1.5 h-3.5 w-3 shrink-0 text-clearwater" aria-hidden>
                  <path d="M1 15 6 1l5 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                {i}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <dl className="mt-6 grid max-w-[72ch] gap-x-6 gap-y-1 text-housing-700 sm:grid-cols-[8.5rem_1fr] sm:gap-y-3">
        <dt className="text-sm font-semibold text-housing sm:pt-0.5">How often</dt>
        <dd className="mb-3 sm:mb-0">{s.often}</dd>
        {s.why && (
          <>
            <dt className="text-sm font-semibold text-housing sm:pt-0.5">Why it&apos;s needed</dt>
            <dd className="mb-3 sm:mb-0">
              {s.why}
              {s.source && (
                <>
                  {" "}
                  <a href={s.source.url} rel="noopener" className="text-clearwater-600 underline underline-offset-4">
                    Source: {s.source.name}
                  </a>
                </>
              )}
            </dd>
          </>
        )}
        {s.note && (
          <>
            <dt className="text-sm font-semibold text-housing sm:pt-0.5">Good to know</dt>
            <dd>{s.note}</dd>
          </>
        )}
      </dl>
      <Link
        href={s.offer === "plan" ? planUrl(s.id) : `/request?service=${s.id}`}
        className="mt-4 inline-block py-1 font-semibold text-clearwater-600 underline underline-offset-4"
      >
        {s.offer === "plan" ? "See plans and prices" : `Ask about ${inSentence(s.name)}`}
      </Link>
    </article>
  );
}
