"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { formatCents } from "@/lib/money";
import { MAX_LINE_QTY, SUBSCRIBE_DISCOUNT, unitPriceCents, type PurchaseMode } from "@/lib/cart/pricing";
import { intervalText } from "@/lib/subscriptions/schedule";
import { airSku, FORMAT_LABEL } from "@/lib/catalog/sku";
import type { VariantView } from "@/lib/data/catalog";

type Props = {
  product: { slug: string; name: string; category: string; ratedDays: number };
  variants: VariantView[];
  /** Air filters only: the MERV lines, to switch rating at the same size. */
  airLines?: { merv: number; slug: string }[];
};

/** Reads ?sku= so search results and cart links open on the right size. */
export function PurchasePanelWithParams(props: Props) {
  const sku = useSearchParams().get("sku")?.toUpperCase() ?? undefined;
  return <PurchasePanel key={sku ?? ""} {...props} initialSku={sku} />;
}

export function PurchasePanel({ product, variants, airLines, initialSku }: Props & { initialSku?: string }) {
  const { add } = useCart();
  // Radio names must be unique: Next.js keeps hidden copies of earlier pages mounted.
  const uid = useId();
  const start = variants.find((v) => v.sku === initialSku) ?? variants[0];
  const [sku, setSku] = useState(start.sku);
  const [mode, setMode] = useState<PurchaseMode>("subscribe");
  const [qty, setQty] = useState(1);
  const v = variants.find((x) => x.sku === sku) ?? start;
  const isAir = product.category === "AIR";

  const depths = useMemo(
    () => [...new Set(variants.map((x) => x.depthIn).filter((d): d is number => d !== null))].sort((a, b) => a - b),
    [variants],
  );
  const [depth, setDepth] = useState(start.depthIn ?? depths[0]);
  const sizesAtDepth = variants.filter((x) => x.depthIn === depth);

  const once = v.priceCents;
  const sub = unitPriceCents(v.priceCents, "subscribe");
  const unit = mode === "subscribe" ? sub : once;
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
            <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-4" role="radiogroup" aria-label="Size">
              {sizesAtDepth.map((x) => (
                <button
                  key={x.sku}
                  type="button"
                  role="radio"
                  aria-checked={x.sku === v.sku}
                  onClick={() => setSku(x.sku)}
                  className={`rounded-field px-2 py-2 text-base font-condensed tabular-nums ${x.sku === v.sku ? "bg-clearwater font-semibold text-white" : "bg-media hover:bg-media-deep"}`}
                >
                  {x.widthIn} × {x.heightIn}
                </button>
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
                  <span className="text-sm tabular-nums">{formatCents(x.priceCents)}</span>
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

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold">How to buy</legend>
        <div className="mt-2 space-y-2">
          {(
            [
              [
                "subscribe",
                `Subscribe, ships ${every}`,
                sub,
                `Save ${Math.round(SUBSCRIBE_DISCOUNT * 100)}%, shipping included. Skip or cancel any time.`,
              ],
              ["once", "One time", once, "Shipping added at checkout."],
            ] as const
          ).map(([m, label, price, note]) => (
            <label
              key={m}
              className={`flex cursor-pointer items-start gap-3 rounded-field border px-3 py-3 has-focus-visible:outline-2 has-focus-visible:outline-clearwater ${mode === m ? "border-clearwater bg-clearwater-100" : "border-line hover:border-housing-500"}`}
            >
              <input
                type="radio"
                name={`mode-${uid}`}
                className="mt-1 accent-clearwater"
                checked={mode === m}
                onChange={() => setMode(m)}
              />
              <span className="flex-1">
                <span className="flex justify-between gap-3 font-semibold">
                  {label}
                  <span className="tabular-nums">
                    {m === "subscribe" && (
                      <span className="mr-2 text-sm font-normal text-housing-500 line-through">
                        {formatCents(once)}
                      </span>
                    )}
                    {formatCents(price)}
                  </span>
                </span>
                <span className="mt-0.5 block text-sm text-housing-500">{note}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-5 flex gap-2">
        <div className="flex items-center rounded-field border border-line">
          <button
            type="button"
            className="grid size-11 place-items-center disabled:opacity-30"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            aria-label="One fewer"
          >
            <Minus className="size-4" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_LINE_QTY}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Math.min(MAX_LINE_QTY, Math.floor(Number(e.target.value) || 1))))}
            aria-label="Quantity"
            className="w-12 [appearance:textfield] bg-transparent text-center font-semibold tabular-nums [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            className="grid size-11 place-items-center disabled:opacity-30"
            onClick={() => setQty((q) => Math.min(MAX_LINE_QTY, q + 1))}
            disabled={qty >= MAX_LINE_QTY}
            aria-label="One more"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <button
          type="button"
          className="btn flex-1 btn-primary"
          onClick={() =>
            add({
              sku: v.sku,
              quantity: qty,
              mode,
              slug: product.slug,
              productName: product.name,
              variantName: v.name,
              intervalDays: product.ratedDays,
              listCents: v.priceCents,
              unitCents: unit,
            })
          }
        >
          <ShoppingCart className="size-4" aria-hidden /> Add to cart
        </button>
      </div>
    </div>
  );
}
