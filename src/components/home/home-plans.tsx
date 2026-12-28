"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Check, Star, Wrench } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { formatCents } from "@/lib/money";
import { signUpUrl } from "@/lib/subscriptions/add-filter";
import { planById } from "@/lib/subscriptions/plans";
import {
  BASE_VISIT_CENTS,
  CARBON_CENTS,
  EXTRA_FILTER_CENTS,
  INCLUDED_FILTERS,
  MERV_14_CENTS,
  MERV_RATINGS,
  SETUP_FEE_CENTS,
  SMOKE_BATTERY_CENTS,
  SMOKE_BATTERY_OFFERED,
  thicknessCents,
  VISIT_PRICE_CENTS,
  visitCharge,
  type Merv,
} from "@/lib/subscriptions/visits";

const MERV_NOTE: Record<Merv, string> = {
  8: "Dust, lint and pollen. Suits most homes.",
  11: "Adds pet dander and fine dust.",
  13: "Adds smoke particles. Check that your system can take it.",
};
const COUNTS = [1, 2, 3, 4, 5, 6] as const;

const choice = (on: boolean) =>
  `cursor-pointer rounded-field border px-4 py-2 text-sm font-semibold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-clearwater ${
    on ? "border-housing bg-housing text-white" : "border-line bg-white hover:border-housing-500"
  }`;

/** Home plan prices for the MERV rating and number of filters the visitor picks. */
export function HomePlans() {
  const uid = useId();
  const [merv, setMerv] = useState<Merv>(8);
  const [count, setCount] = useState<number>(2);
  // Signature is for two or more filters; a visit with one is billed as Essential.
  const visit = (id: "good" | "best") =>
    visitCharge([{ quantity: Math.max(2, count), unitPriceCents: 0, merv, depthIn: 1 }], id).totalCents;

  return (
    <div>
      <div className="mt-8 flex flex-wrap gap-x-10 gap-y-6">
        <fieldset>
          <legend className="text-sm font-semibold">MERV rating</legend>
          <div className="mt-2 flex gap-2">
            {MERV_RATINGS.map((m) => (
              <label key={m} className={choice(m === merv)}>
                <input
                  type="radio"
                  name={`merv-${uid}`}
                  value={m}
                  checked={m === merv}
                  onChange={() => setMerv(m)}
                  className="sr-only"
                />
                MERV {m}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-housing-500">{MERV_NOTE[merv]}</p>
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold">1-inch filters in your home</legend>
          <div className="mt-2 flex gap-2">
            {COUNTS.map((n) => (
              <label key={n} className={choice(n === count)}>
                <input
                  type="radio"
                  name={`count-${uid}`}
                  value={n}
                  checked={n === count}
                  onChange={() => setCount(n)}
                  className="sr-only"
                />
                {n}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <ul className="mt-8 grid gap-5 lg:grid-cols-3" aria-live="polite">
        <li className="flex flex-col rounded-panel border border-line bg-white p-6">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-xl font-bold font-plate">Essential</h3>
            <span className="flex items-center gap-1.5 text-sm font-semibold text-clearwater-600">
              <Wrench className="size-4" aria-hidden /> We replace it
            </span>
          </div>
          <p className="mt-2 text-housing-500">
            For homes with one filter. We bring it, install it and take the old one away.
          </p>
          <p className="mt-5 text-3xl font-bold font-plate tabular-nums" data-testid="price-base">
            {formatCents(BASE_VISIT_CENTS[merv])}
            <span className="mt-1 block font-sans text-sm font-normal text-housing-500">every 3 months</span>
          </p>
          <p className="text-sm text-housing-500">
            {count > 1
              ? "Covers one filter. For two or more, choose Signature or Reserve."
              : "Filter and labor included."}{" "}
            First visit {formatCents(BASE_VISIT_CENTS[merv] + SETUP_FEE_CENTS)} with the one-time{" "}
            {formatCents(SETUP_FEE_CENTS)} setup fee.
          </p>
          <Includes
            items={[
              "One 1-inch air filter each visit",
              "MERV 8, 11 or 13, your choice",
              "Installed for you, old filter taken away",
              "An email before each visit to confirm the day",
            ]}
          />
          <Link href={signUpUrl({ plan: "good" })} className="mt-auto btn w-full btn-primary">
            Set up Essential
          </Link>
        </li>
        {(["good", "best"] as const).map((id) => {
          const plan = planById(id);
          const top = id === "best";
          const total = visit(id);
          const extra = Math.max(0, count - INCLUDED_FILTERS[id]);
          const muted = top ? "text-white/70" : "text-housing-500";
          return (
            <li
              key={id}
              className={`flex flex-col rounded-panel border p-6 ${
                top ? "border-housing bg-housing text-white shadow-lift" : "border-line bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <h3 className="text-xl font-bold font-plate">{plan.name}</h3>
                <span
                  className={`flex items-center gap-1.5 text-sm font-semibold ${top ? "text-clearwater-100" : "text-clearwater-600"}`}
                >
                  {top ? <Star className="size-4" aria-hidden /> : <Wrench className="size-4" aria-hidden />}
                  {plan.method}
                </span>
              </div>
              <p className={`mt-2 ${top ? "text-white/80" : "text-housing-500"}`}>{plan.summary}</p>
              <p className="mt-5 text-3xl font-bold font-plate tabular-nums" data-testid={`price-${id}`}>
                {formatCents(total)}
                <span className={`mt-1 block font-sans text-sm font-normal ${muted}`}>every 3 months</span>
              </p>
              <p className={`text-sm ${muted}`}>
                {extra > 0
                  ? `Includes ${extra} extra filter${extra === 1 ? "" : "s"} at ${formatCents(EXTRA_FILTER_CENTS[merv])} each.`
                  : id === "good" && count === 1
                    ? "Covers up to two filters. For one, Essential costs less."
                    : "Filters and labor included."}{" "}
                First visit {formatCents(total + SETUP_FEE_CENTS)} with the one-time {formatCents(SETUP_FEE_CENTS)}{" "}
                setup fee.
              </p>
              <Includes items={plan.includes} dark={top} />
              <Link href={signUpUrl({ plan: id })} className="mt-auto btn w-full btn-primary">
                Set up {plan.name}
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 rounded-panel border border-line bg-white">
        <table className="w-full text-left text-sm">
          <caption className="px-4 pt-4 pb-2 text-left font-semibold sm:px-5">Prices by MERV rating</caption>
          <thead className="text-housing-500">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium sm:px-5">
                Plan
              </th>
              {MERV_RATINGS.map((m) => (
                <th key={m} scope="col" className="py-2 pr-4 text-right font-medium sm:px-5">
                  <span className="sr-only sm:not-sr-only">MERV </span>
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[
              { name: "Essential, 1 filter a visit", prices: BASE_VISIT_CENTS },
              { name: "Signature, up to 2 filters a visit", prices: VISIT_PRICE_CENTS.good },
              { name: "Reserve, up to 4 filters a visit", prices: VISIT_PRICE_CENTS.best },
              { name: "Each extra 1-inch filter", prices: EXTRA_FILTER_CENTS },
            ].map((row) => (
              <tr key={row.name} className="border-t border-line">
                <th scope="row" className="px-4 py-2.5 font-medium sm:px-5">
                  {row.name}
                </th>
                {MERV_RATINGS.map((m) => (
                  <td key={m} className="py-2.5 pr-4 text-right tabular-nums sm:px-5">
                    {formatCents(row.prices[m]).replace(".00", "")}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 grid gap-6 text-sm text-housing-500 md:grid-cols-2">
        <div>
          <h3 className="font-semibold text-housing">Thicker and specialty filters</h3>
          <p className="mt-1">These cost more, added per filter each time we replace one:</p>
          <ul className="mt-2 space-y-1">
            <li>2-inch filter: {formatCents(thicknessCents(2))}</li>
            <li>4-inch filter: {formatCents(thicknessCents(4))}</li>
            <li>5-inch filter: {formatCents(thicknessCents(5))}</li>
            <li>Carbon odor filter: {formatCents(CARBON_CENTS)}</li>
            <li>MERV 14: {formatCents(MERV_14_CENTS)} on top of the MERV 13 price</li>
            <li>Custom sizes and other specialty filters: we give you the price before we install anything</li>
          </ul>
        </div>
        <div>
          <h3 className="font-semibold text-housing">How you&apos;re billed</h3>
          <p className="mt-1">
            Essential, Signature and Reserve repeat every three months until you cancel. To cancel, email us. We bill
            each visit after it is done, plus sales tax. If a visit mixes MERV ratings, the highest rating sets the plan
            price.
          </p>
          <p className="mt-2">
            The {formatCents(SETUP_FEE_CENTS)} setup fee is billed once per home, with your first visit. It covers
            measuring and labeling every filter. There is no cancellation fee.
          </p>
        </div>
        {SMOKE_BATTERY_OFFERED && (
          <div>
            <h3 className="font-semibold text-housing">Smoke detector batteries</h3>
            <p className="mt-1">
              We can change the batteries in your home&apos;s smoke detectors during a visit for{" "}
              {formatCents(SMOKE_BATTERY_CENTS)}, batteries included. We add it only when you ask. Email{" "}
              <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold whitespace-nowrap underline">
                {SUPPORT_EMAIL}
              </a>{" "}
              before your visit. Detectors with a sealed 10-year battery can&apos;t have it changed.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Includes({ items, dark = false }: { items: readonly string[]; dark?: boolean }) {
  return (
    <ul className="mt-5 mb-6 space-y-2 text-sm">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <Check className={`mt-0.5 size-4 shrink-0 ${dark ? "text-clearwater-100" : "text-clearwater"}`} aria-hidden />
          {item}
        </li>
      ))}
    </ul>
  );
}
