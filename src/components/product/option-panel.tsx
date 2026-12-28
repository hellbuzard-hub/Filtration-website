"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Wrench } from "lucide-react";
import { OpeningNote } from "@/components/layout/opening-note";
import { isEquipmentFilter } from "@/lib/catalog/divisions";
import { formatCents } from "@/lib/money";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import { BASE_VISIT_CENTS, installedCents, SETUP_FEE_CENTS } from "@/lib/subscriptions/visits";
import { intervalText } from "@/lib/subscriptions/schedule";
import { addFilterUrl } from "@/lib/subscriptions/add-filter";
import { airSku, FORMAT_LABEL } from "@/lib/catalog/sku";
import type { VariantView } from "@/lib/data/catalog";

type Props = {
  product: { slug: string; name: string; category: string; ratedDays: number };
  variants: VariantView[];
  /** Air filters only: the MERV lines, to switch rating at the same size. */
  airLines?: { merv: number; slug: string }[];
};

/** Changing one of these may count as plumbing, and each county decides. */
const COUNTY_RULES = ["FRIDGE", "CARTRIDGE", "RO", "SHOWER", "FOODSERVICE"];

/** Reads ?sku= so search results open on the right size. */
export function OptionPanelWithParams(props: Props) {
  const sku = useSearchParams().get("sku")?.toUpperCase() ?? undefined;
  return <OptionPanel key={sku ?? ""} {...props} initialSku={sku} />;
}

export function OptionPanel({ product, variants, airLines, initialSku }: Props & { initialSku?: string }) {
  // Radio names must be unique: Next.js keeps hidden copies of earlier pages mounted.
  const uid = useId();
  const start = variants.find((v) => v.sku === initialSku) ?? variants[0];
  const [sku, setSku] = useState(start.sku);
  const v = variants.find((x) => x.sku === sku) ?? start;
  const isAir = product.category === "AIR";

  const depths = useMemo(
    () => [...new Set(variants.map((x) => x.depthIn).filter((d): d is number => d !== null))].sort((a, b) => a - b),
    [variants],
  );
  const [depth, setDepth] = useState(start.depthIn ?? depths[0]);
  const sizesAtDepth = variants.filter((x) => x.depthIn === depth);

  const cents = installedCents(v);
  const every = intervalText(product.ratedDays);

  const specs: [string, string][] = [
    ...(v.widthIn ? [["Nominal size", `${v.widthIn} × ${v.heightIn} × ${v.depthIn} in`] as [string, string]] : []),
    ...(v.merv ? [["Rating", `MERV ${v.merv}`] as [string, string]] : []),
    ...(v.format ? [["Housing", FORMAT_LABEL[v.format] ?? v.format] as [string, string]] : []),
    ...(v.micron ? [["Rating", `${v.micron} µm`] as [string, string]] : []),
    ...(v.gpd ? [["Membrane", `${v.gpd} gallons per day`] as [string, string]] : []),
    ...(v.packSize > 1 ? [["Pack", `${v.packSize} filters`] as [string, string]] : []),
    ["Replace", every],
    ["SKU", v.sku],
  ];

  return (
    <div className="rounded-panel border border-line bg-white p-5 shadow-lift sm:p-6">
      {isAir ? (
        <>
          {airLines && airLines.length > 1 && (
            <fieldset>
              <legend className="text-sm font-semibold">Rating</legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {airLines.map((l) => {
                  const current = l.slug === product.slug;
                  const target = v.widthIn ? airSku(v.widthIn, v.heightIn!, v.depthIn!, l.merv) : undefined;
                  return current ? (
                    <span
                      key={l.merv}
                      aria-current="true"
                      className="rounded-field bg-housing px-3 py-2 text-center text-sm font-semibold text-white"
                    >
                      MERV {l.merv}
                    </span>
                  ) : (
                    <Link
                      key={l.merv}
                      href={`/products/${l.slug}${target ? `?sku=${target}` : ""}`}
                      scroll={false}
                      className="rounded-field border border-line px-3 py-2 text-center text-sm font-medium hover:border-housing-500"
                    >
                      MERV {l.merv}
                    </Link>
                  );
                })}
              </div>
            </fieldset>
          )}
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">Depth</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {depths.map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === depth}
                  onClick={() => {
                    setDepth(d);
                    const same = variants.find(
                      (x) => x.depthIn === d && x.widthIn === v.widthIn && x.heightIn === v.heightIn,
                    );
                    setSku((same ?? variants.find((x) => x.depthIn === d)!).sku);
                  }}
                  className={`min-w-16 rounded-field px-3 py-2 text-sm font-semibold ${d === depth ? "bg-housing text-white" : "border border-line hover:border-housing-500"}`}
                >
                  {d} in
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold">
              Size <span className="font-normal text-housing-500">(width × height, as printed on the frame)</span>
            </legend>
            <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
              {sizesAtDepth.map((x) => (
                <label
                  key={x.sku}
                  className={`cursor-pointer rounded-field px-2 py-2 text-center text-base font-condensed tabular-nums has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-clearwater ${x.sku === v.sku ? "bg-clearwater-600 font-semibold text-white" : "bg-media hover:bg-media-deep"}`}
                >
                  <input
                    type="radio"
                    name={`size-${uid}`}
                    value={x.sku}
                    checked={x.sku === v.sku}
                    onChange={() => setSku(x.sku)}
                    className="sr-only"
                  />
                  {x.widthIn} × {x.heightIn}
                </label>
              ))}
            </div>
          </fieldset>
        </>
      ) : (
        variants.length > 1 && (
          <fieldset>
            <legend className="text-sm font-semibold">Option</legend>
            <div className="mt-2 space-y-1.5">
              {variants.map((x) => (
                <label
                  key={x.sku}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-field border px-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-clearwater ${x.sku === v.sku ? "border-clearwater bg-clearwater-100" : "border-line hover:border-housing-500"}`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`variant-${uid}`}
                      className="accent-clearwater"
                      checked={x.sku === v.sku}
                      onChange={() => setSku(x.sku)}
                    />
                    <span className="text-sm font-medium">{x.name}</span>
                  </span>
                  <span className="text-sm tabular-nums">{formatCents(installedCents(x))}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )
      )}

      {/* Rating plate: the specs of the selected option. */}
      <dl
        className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-field border border-housing/15 bg-pleats px-4 py-3 text-sm"
        data-testid="spec-plate"
      >
        {specs.map(([k, val], i) => (
          <div key={`${k}-${i}`} className="contents">
            <dt className="text-housing-500">{k}</dt>
            <dd className="text-right font-semibold font-condensed tabular-nums">{val}</dd>
          </div>
        ))}
      </dl>

      {isEquipmentFilter(product.category) ? (
        <>
          <p className="mt-5 text-2xl font-bold font-plate tabular-nums" data-testid="visit-price">
            {formatCents(cents)}
            <span className="ml-2 font-sans text-sm font-normal text-housing-500">for the filter, on request</span>
          </p>
          <p className="mt-1 text-sm text-housing-500">
            We don&apos;t fit this one. Your maintenance team or the equipment&apos;s service company does. Ask us about
            bringing it on a visit.
          </p>
          <Link href="/request?service=other&for=PLANT" className="mt-5 btn w-full btn-primary">
            Ask about this filter
          </Link>
        </>
      ) : (
        <>
          <div className="mt-5">
            <p className="text-2xl font-bold font-plate tabular-nums" data-testid="visit-price">
              {formatCents(cents)}
              <span className="ml-2 font-sans text-sm font-normal text-housing-500">
                {v.merv ? "a visit, filter and labor included" : "added to a visit"}
              </span>
            </p>
            <p className="mt-1 text-sm text-housing-500">
              {v.merv
                ? "This is the Essential price, for one filter replaced on a visit. A second filter on the same visit costs less."
                : `Installed on the same visit as your other filters. Home visits start at ${formatCents(BASE_VISIT_CENTS[8])}.`}{" "}
              A home&apos;s first visit adds a one-time {formatCents(SETUP_FEE_CENTS)} setup fee.
            </p>
            {COUNTY_RULES.includes(product.category) && product.slug !== "hood-baffle-grease-filter" && (
              <p className="mt-1 text-sm text-housing-500">
                For water filters we confirm your county&apos;s rules before the first change.
              </p>
            )}
          </div>
          <Link href={addFilterUrl({ sku: v.sku })} className="mt-5 btn w-full btn-primary">
            <Wrench className="size-4" aria-hidden /> Have us install it
          </Link>
          <p className="mt-2 text-sm text-housing-500">Offered {SERVICE_AREA_TEXT}.</p>
        </>
      )}
      <OpeningNote className="mt-2" />
    </div>
  );
}
