"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { Loader2, Lock, MapPin } from "lucide-react";
import { useCart } from "@/components/cart/cart-provider";
import { dispatch } from "@/components/cart/cart-store";
import { applyPriced, syncPrices } from "@/components/cart/sync-prices";
import { formatCents } from "@/lib/money";
import { unitPriceCents, type PricedCart } from "@/lib/cart/pricing";
import { shippingCents, SHIPPING_TEXT } from "@/lib/cart/shipping";
import { intervalText } from "@/lib/subscriptions/schedule";

export type CheckoutAddress = { id: string; name: string; address: string };

type ApiError = { error?: string; cart?: PricedCart };

const STRIPE_ADDRESS = "";

export function CheckoutView({
  signedIn,
  addresses,
  cancelled,
  paymentReady,
  paymentDown = false,
}: {
  signedIn: boolean;
  addresses: CheckoutAddress[];
  cancelled: boolean;
  /** False until both Stripe secrets are set and Stripe accepts the key. */
  paymentReady: boolean;
  /** Payments are set up but Stripe couldn't be reached just now. */
  paymentDown?: boolean;
}) {
  const { lines, hydrated, open } = useCart();
  const uid = useId();
  const [notices, setNotices] = useState<string[]>([]);
  const [priced, setPriced] = useState(false);
  const [addressId, setAddressId] = useState(addresses[0]?.id ?? STRIPE_ADDRESS);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  // Price the cart on the server before showing a total to pay.
  useEffect(() => {
    if (!hydrated) return;
    const ctrl = new AbortController();
    syncPrices(ctrl.signal)
      .then((msgs) => {
        if (msgs) setNotices(msgs);
        setPriced(true);
      })
      .catch(() => setPriced(true));
    return () => ctrl.abort();
  }, [hydrated]);

  const subtotal = lines.reduce((n, l) => n + l.unitCents * l.quantity, 0);
  const savings = lines.reduce((n, l) => n + (l.listCents - l.unitCents) * l.quantity, 0);
  const hasSubscription = lines.some((l) => l.mode === "subscribe");
  const shipping = shippingCents(subtotal, hasSubscription);
  const total = subtotal + shipping;

  // Subscriptions ship to a saved address, so "enter it at payment" isn't offered for them.
  const shipChoice = hasSubscription && addressId === STRIPE_ADDRESS ? (addresses[0]?.id ?? "") : addressId;
  const needsAccount = hasSubscription && !signedIn;
  const needsAddress = hasSubscription && signedIn && addresses.length === 0;
  const canPay = paymentReady && priced && lines.length > 0 && !needsAccount && !needsAddress && !paying;

  const buyOnce = () => {
    for (const l of lines.filter((x) => x.mode === "subscribe")) {
      dispatch({
        type: "setMode",
        sku: l.sku,
        mode: "subscribe",
        to: "once",
        unitCents: unitPriceCents(l.listCents, "once"),
      });
    }
  };

  const pay = async () => {
    setError(null);
    setPaying(true);
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: lines.map(({ sku, quantity, mode }) => ({ sku, quantity, mode })),
          locationId: shipChoice || undefined,
          expectedTotalCents: total,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as ApiError & { url?: string };
      if (res.ok && body.url) {
        window.location.assign(body.url);
        return; // stay in the paying state while the browser leaves
      }
      if (body.cart) setNotices(applyPriced(body.cart));
      setError(body.error ?? "We couldn't start checkout. Try again in a moment.");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    }
    setPaying(false);
  };

  if (!hydrated) return <div className="mt-8 h-96 animate-pulse rounded-panel bg-media-deep" />;
  if (lines.length === 0) {
    return (
      <div className="mt-8 max-w-xl rounded-panel border border-line bg-white p-6">
        {cancelled && <p className="mb-3 text-sm text-housing-500">Payment cancelled. Nothing was charged.</p>}
        <p className="text-xl font-bold font-plate">Your cart is empty</p>
        <p className="mt-2 text-housing-500">
          Search by appliance model, filter size or the part number on your old filter.
        </p>
        <Link href="/find" className="mt-4 btn btn-primary">
          Find my filter
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem] lg:items-start">
      <div className="space-y-8">
        {cancelled && (
          <p role="status" className="rounded-panel border border-line bg-white px-4 py-3 text-sm">
            Payment cancelled. Nothing was charged, and your cart is still here.
          </p>
        )}
        {notices.length > 0 && (
          <ul
            role="status"
            className="space-y-1 rounded-panel border border-sediment/30 bg-sediment-100 px-4 py-3 text-sm text-sediment-700"
          >
            {notices.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        <section aria-labelledby="items-title">
          <div className="flex items-baseline justify-between gap-4">
            <h2 id="items-title" className="text-lg font-semibold">
              Items
            </h2>
            <button
              type="button"
              onClick={open}
              className="text-sm font-semibold text-clearwater-600 underline-offset-2 hover:underline"
            >
              Edit cart
            </button>
          </div>
          <ul
            className="mt-3 divide-y divide-line rounded-panel border border-line bg-white"
            data-testid="checkout-items"
          >
            {lines.map((l) => (
              <li key={`${l.sku}:${l.mode}`} className="flex items-start justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="font-semibold">{l.productName}</p>
                  <p className="text-sm text-housing-700">{l.variantName}</p>
                  <p className="mt-1 text-sm text-housing-500">
                    {l.mode === "subscribe" ? `Subscription, replaced ${intervalText(l.intervalDays)}` : "One time"}
                    {l.quantity > 1 ? `. ${l.quantity} × ${formatCents(l.unitCents)}` : ""}
                  </p>
                </div>
                <p className="shrink-0 font-semibold tabular-nums">{formatCents(l.unitCents * l.quantity)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="ship-title">
          <h2 id="ship-title" className="text-lg font-semibold">
            Ship to
          </h2>
          {needsAccount ? (
            <div className="mt-3 rounded-panel border border-line bg-white p-5" data-testid="needs-account">
              <p>
                Subscriptions are managed from an account, where you can skip, pause or change each filter. Sign in or
                create one to continue. Your cart stays saved.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/account/login?callbackUrl=/checkout" className="btn text-sm btn-primary">
                  Sign in
                </Link>
                <Link href="/account/register?callbackUrl=/checkout" className="btn text-sm btn-outline">
                  Create an account
                </Link>
                <button type="button" onClick={buyOnce} className="btn text-sm btn-outline">
                  Buy once instead
                </button>
              </div>
            </div>
          ) : needsAddress ? (
            <div className="mt-3 rounded-panel border border-line bg-white p-5">
              <p>Add the address your filters go to. Subscriptions are kept per address.</p>
              <Link href="/account/locations/new?next=/checkout" className="mt-4 btn text-sm btn-primary">
                Add an address
              </Link>
            </div>
          ) : addresses.length === 0 ? (
            <p className="mt-3 rounded-panel border border-line bg-white p-5 text-housing-700">
              You&apos;ll enter your shipping address on the payment page.
              {!signedIn && (
                <>
                  {" "}
                  <Link
                    href="/account/login?callbackUrl=/checkout"
                    className="font-semibold text-clearwater-600 underline underline-offset-2"
                  >
                    Sign in
                  </Link>{" "}
                  to use a saved address.
                </>
              )}
            </p>
          ) : (
            <fieldset className="mt-3">
              <legend className="sr-only">Shipping address</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {addresses.map((a) => (
                  <AddressOption
                    key={a.id}
                    name={`ship-${uid}`}
                    checked={shipChoice === a.id}
                    onChange={() => setAddressId(a.id)}
                    title={a.name}
                    detail={a.address}
                  />
                ))}
                {!hasSubscription && (
                  <AddressOption
                    name={`ship-${uid}`}
                    checked={shipChoice === STRIPE_ADDRESS}
                    onChange={() => setAddressId(STRIPE_ADDRESS)}
                    title="Another address"
                    detail="Enter it on the payment page."
                  />
                )}
              </div>
              {hasSubscription && (
                <p className="mt-2 text-sm text-housing-500">
                  Subscriptions ship to a saved address.{" "}
                  <Link
                    href="/account/locations/new?next=/checkout"
                    className="font-semibold text-clearwater-600 underline underline-offset-2"
                  >
                    Add another
                  </Link>
                </p>
              )}
            </fieldset>
          )}
        </section>
      </div>

      <aside
        aria-labelledby="summary-title"
        className="rounded-panel border border-line bg-white p-5 lg:sticky lg:top-24"
        data-testid="checkout-summary"
      >
        <h2 id="summary-title" className="text-lg font-semibold">
          Order summary
        </h2>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd className="tabular-nums">{formatCents(subtotal)}</dd>
          </div>
          {savings > 0 && (
            <div className="flex justify-between text-clearwater-600">
              <dt>Subscription savings included</dt>
              <dd className="tabular-nums">{formatCents(savings)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt>Shipping</dt>
            <dd className="tabular-nums">{shipping === 0 ? "Free" : formatCents(shipping)}</dd>
          </div>
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold">
            <dt>Total</dt>
            <dd className="tabular-nums" data-testid="checkout-total">
              {formatCents(total)}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-xs text-housing-500">{SHIPPING_TEXT}</p>

        {error && (
          <p role="alert" className="mt-4 rounded-field bg-alert/10 px-3 py-2 text-sm text-alert">
            {error}
          </p>
        )}
        <button type="button" onClick={pay} disabled={!canPay} className="mt-5 btn w-full btn-primary">
          {paying ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Opening secure payment
            </>
          ) : paymentReady ? (
            `Pay ${formatCents(total)}`
          ) : paymentDown ? (
            "Payment is unavailable right now"
          ) : (
            "Payment isn't switched on yet"
          )}
        </button>
        <p className="mt-3 flex gap-2 text-xs leading-relaxed text-housing-500">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Payment is on Stripe&apos;s secure page. We never see or store your card number.
        </p>
        {hasSubscription && (
          <p className="mt-3 text-xs leading-relaxed text-housing-500" data-testid="subscription-terms">
            Your card is saved for your subscriptions. Each later shipment is charged when it leaves, at the price shown
            in My filters. Skip, pause or cancel any filter there at any time.
          </p>
        )}
      </aside>
    </div>
  );
}

function AddressOption({
  name,
  checked,
  onChange,
  title,
  detail,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  detail: string;
}) {
  return (
    <label
      className={`flex cursor-pointer gap-3 rounded-panel border bg-white p-4 has-focus-visible:outline-2 has-focus-visible:outline-clearwater ${checked ? "border-clearwater ring-1 ring-clearwater" : "border-line"}`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 accent-clearwater" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 font-semibold">
          <MapPin className="size-4 text-housing-500" aria-hidden />
          {title}
        </span>
        <span className="mt-0.5 block text-sm text-housing-500">{detail}</span>
      </span>
    </label>
  );
}
