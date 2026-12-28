"use client";

import { useActionState, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { createSubscription, type NewSubscriptionState } from "@/app/(site)/account/subscriptions/actions";
import { formatCents } from "@/lib/money";
import { OutsideArea } from "@/components/layout/outside-area";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";
import { PLANS } from "@/lib/subscriptions/plans";
import { SETUP_FEE_CENTS, visitCharge, visitName, type VisitItem } from "@/lib/subscriptions/visits";
import { INTERVAL_OPTIONS, intervalLabel } from "@/lib/subscriptions/schedule";
import { placeCategory } from "@/lib/catalog/divisions";

export type PickerLocation = { id: string; name: string; handService: boolean; industrial: boolean };
export type PickerProduct = {
  id: string;
  name: string;
  category: string;
  ratedDays: number;
  variants: {
    id: string;
    sku: string;
    name: string;
    priceCents: number;
    merv: number | null;
    depthIn: number | null;
  }[];
};

const control =
  "mt-1 h-11 w-full rounded-field border border-line bg-white px-3 text-housing focus:border-clearwater focus:outline-2 focus:outline-clearwater/30 aria-[invalid=true]:border-alert";

function Err({ id, errors }: { id: string; errors?: string[] }) {
  return errors?.length ? (
    <p id={id} className="mt-1 text-sm text-alert">
      {errors[0]}
    </p>
  ) : null;
}

/** The rated interval, or the nearest schedule option to it. */
const nearestInterval = (days: number) =>
  INTERVAL_OPTIONS.reduce((best, d) => (Math.abs(d - days) < Math.abs(best - days) ? d : best));

export function NewSubscriptionForm({
  locations,
  products,
  today,
  initialLocationId,
  initialSku,
  initialPlan = "good",
}: {
  locations: PickerLocation[];
  products: PickerProduct[];
  today: string;
  initialLocationId?: string;
  /** Opens the form on this option, from a product page. */
  initialSku?: string;
  /** Opens the form on this plan, from the pricing page. */
  initialPlan?: "good" | "best";
}) {
  const startProduct = products.find((p) => p.variants.some((v) => v.sku === initialSku)) ?? products[0];
  const startVariant = startProduct?.variants.find((v) => v.sku === initialSku) ?? startProduct?.variants[0];
  const [state, action, pending] = useActionState<NewSubscriptionState, FormData>(createSubscription, {});
  const [locationId, setLocationId] = useState(initialLocationId ?? locations[0]?.id);
  const [productId, setProductId] = useState(startProduct?.id);
  const [variantId, setVariantId] = useState<string | undefined>(startVariant?.id);
  const [quantity, setQuantity] = useState(1);
  const [intervalDays, setIntervalDays] = useState<number>(nearestInterval(startProduct?.ratedDays ?? 90));
  // Controlled so a failed submit keeps what the customer typed.
  const [label, setLabel] = useState("");
  const [installedOn, setInstalledOn] = useState(today);
  const [plan, setPlan] = useState(initialPlan);

  const location = locations.find((l) => l.id === locationId);
  const product = products.find((p) => p.id === productId);
  const variant = product?.variants.find((v) => v.id === variantId);
  const fe = state.fieldErrors;

  const groups = useMemo(() => {
    const m = new Map<string, PickerProduct[]>();
    for (const p of products) m.set(p.category, [...(m.get(p.category) ?? []), p]);
    return [...m];
  }, [products]);

  const handService = !!location?.handService;
  const industrial = !!location?.industrial;
  const offered = handService || industrial;
  const safeQty = Number.isInteger(quantity) && quantity >= 1 && quantity <= 500 ? quantity : 1;

  const item: VisitItem | undefined = variant && {
    quantity: safeQty,
    unitPriceCents: variant.priceCents,
    merv: variant.merv,
    depthIn: variant.depthIn,
  };

  return (
    <form action={action} className="space-y-5">
      {state.error && (
        <p
          role="alert"
          className="rounded-field border border-alert/40 bg-alert/5 px-4 py-3 text-sm font-medium text-alert"
        >
          {state.error}
        </p>
      )}

      <div>
        <label htmlFor="sub-location" className="text-sm font-semibold">
          Location
        </label>
        <select
          id="sub-location"
          name="locationId"
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
          className={control}
        >
          {locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <Err id="sub-location-err" errors={fe?.locationId} />
      </div>

      <div>
        <label htmlFor="sub-product" className="text-sm font-semibold">
          Filter
        </label>
        <select
          id="sub-product"
          value={productId}
          onChange={(e) => {
            const p = products.find((x) => x.id === e.target.value);
            setProductId(e.target.value);
            setVariantId(p?.variants[0]?.id);
            if (p) setIntervalDays(nearestInterval(p.ratedDays));
          }}
          className={control}
        >
          {groups.map(([cat, list]) => (
            <optgroup key={cat} label={placeCategory(cat)?.category.name ?? cat}>
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>

      {product && product.variants.length > 1 ? (
        <div>
          <label htmlFor="sub-variant" className="text-sm font-semibold">
            {product.category === "AIR" ? "Size (width × height × depth, inches)" : "Option"}
          </label>
          <select
            id="sub-variant"
            name="variantId"
            value={variantId}
            onChange={(e) => setVariantId(e.target.value)}
            aria-invalid={fe?.variantId?.length ? true : undefined}
            className={control}
          >
            {product.variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <Err id="sub-variant-err" errors={fe?.variantId} />
        </div>
      ) : (
        <input type="hidden" name="variantId" value={variantId ?? ""} />
      )}

      <div>
        <label htmlFor="sub-label" className="text-sm font-semibold">
          Where it&apos;s installed
        </label>
        <input
          id="sub-label"
          name="label"
          required
          maxLength={60}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Kitchen refrigerator, upstairs return, air handler 2"
          aria-invalid={fe?.label?.length ? true : undefined}
          className={control}
        />
        <Err id="sub-label-err" errors={fe?.label} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="sub-qty" className="text-sm font-semibold">
            Quantity per visit
          </label>
          <input
            id="sub-qty"
            name="quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={500}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className={control}
          />
          <Err id="sub-qty-err" errors={fe?.quantity} />
        </div>
        <div>
          <label htmlFor="sub-interval" className="text-sm font-semibold">
            Schedule
          </label>
          <select
            id="sub-interval"
            name="intervalDays"
            value={intervalDays}
            onChange={(e) => setIntervalDays(Number(e.target.value))}
            className={control}
          >
            {INTERVAL_OPTIONS.map((d) => (
              <option key={d} value={d}>
                {intervalLabel(d)}
                {product && d === nearestInterval(product.ratedDays) ? " (suggested)" : ""}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="sub-installed" className="text-sm font-semibold">
            Last replaced
          </label>
          <input
            id="sub-installed"
            name="installedOn"
            type="date"
            max={today}
            value={installedOn}
            onChange={(e) => setInstalledOn(e.target.value)}
            required
            aria-invalid={fe?.installedOn?.length ? true : undefined}
            className={control}
          />
          <Err id="sub-installed-err" errors={fe?.installedOn} />
        </div>
      </div>

      {industrial ? (
        <p className="rounded-field bg-media-deep px-3 py-2.5 text-sm">
          <input type="hidden" name="plan" value="industrial" />
          <span className="font-semibold">Covered by Industrial service.</span> We replace it on schedule with every
          other filter at this site.
        </p>
      ) : !handService ? (
        <div role="status" className="rounded-panel border border-line bg-media p-4">
          <p className="text-sm">
            We can&apos;t add filters at this address yet. Essential, Signature and Reserve visits are offered{" "}
            {SERVICE_AREA_TEXT}.
          </p>
          <OutsideArea className="mt-3" />
        </div>
      ) : (
        <fieldset>
          <legend className="text-sm font-semibold">Plan</legend>
          <div className="mt-1 grid gap-2 sm:grid-cols-2">
            {PLANS.map((p) => {
              const id = p.id === "best" ? "best" : "good";
              const checked = plan === id;
              return (
                <label
                  key={p.id}
                  className={`flex flex-col rounded-field border px-3 py-2.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-clearwater ${
                    checked ? "border-housing bg-housing text-white" : "cursor-pointer border-line bg-white"
                  }`}
                >
                  <input
                    type="radio"
                    name="plan"
                    value={p.id}
                    checked={checked}
                    onChange={() => setPlan(id)}
                    className="sr-only"
                  />
                  <span className="font-semibold">{visitName(item ? [item] : [], p.id)}</span>
                  <span className={checked ? "text-white/80" : "text-housing-500"}>{p.method}</span>
                  <span className="mt-1 tabular-nums">
                    {item ? `${formatCents(visitCharge([item], id).totalCents)} per visit` : ""}
                  </span>
                </label>
              );
            })}
          </div>
          <p className="mt-2 text-sm text-housing-500">
            A home&apos;s first visit adds a one-time {formatCents(SETUP_FEE_CENTS)} setup fee. A visit with one air
            filter is Essential, two or more is Signature. Filters replaced on the same visit share one price. We
            don&apos;t collect cards on this site. Each visit is billed after it&apos;s done, plus sales tax.
          </p>
          <Err id="sub-plan-err" errors={fe?.plan} />
        </fieldset>
      )}

      <button type="submit" disabled={pending || !variant || !offered} className="btn w-full btn-primary">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        Add filter
      </button>
    </form>
  );
}
