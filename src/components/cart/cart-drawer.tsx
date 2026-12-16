"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react";
import { useCart } from "./cart-provider";
import { dispatch, getSnapshot } from "./cart-store";
import { formatCents } from "@/lib/money";
import { MAX_LINE_QTY, unitPriceCents, type PricedCart, type PurchaseMode } from "@/lib/cart/pricing";
import { intervalText } from "@/lib/subscriptions/schedule";
import { SERVICE_AREA_TEXT } from "@/lib/service-area";

/** Slide-in cart built on <dialog>: focus trap, Esc and inert page come with it. */
export function CartDrawer() {
  const { lines, isOpen, close } = useCart();
  const ref = useRef<HTMLDialogElement>(null);
  const uid = useId();
  const [notices, setNotices] = useState<string[]>([]);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (isOpen && !d.open) d.showModal();
    if (!isOpen && d.open) d.close();
  }, [isOpen]);

  // Price the cart on the server each time it opens.
  useEffect(() => {
    if (!isOpen) return;
    const current = getSnapshot();
    if (current.length === 0) return;
    const ctrl = new AbortController();
    fetch("/api/cart/price", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: current.map(({ sku, quantity, mode }) => ({ sku, quantity, mode })) }),
      signal: ctrl.signal,
    })
      .then((r) => (r.ok ? (r.json() as Promise<PricedCart>) : null))
      .then((priced) => {
        if (!priced) return;
        const before = new Map(getSnapshot().map((l) => [`${l.sku}:${l.mode}`, l]));
        const msgs: string[] = [];
        for (const sku of priced.removed) {
          const name = [...before.values()].find((l) => l.sku === sku)?.productName ?? sku;
          msgs.push(`${name} is no longer sold, so we took it out of your cart.`);
        }
        for (const p of priced.lines) {
          const old = before.get(`${p.sku}:${p.mode}`);
          if (old && old.unitCents !== p.unitCents) {
            msgs.push(`${p.productName} is now ${formatCents(p.unitCents)} (was ${formatCents(old.unitCents)}).`);
          }
        }
        dispatch({ type: "sync", priced: priced.lines });
        setNotices(msgs);
      })
      .catch(() => {
        // Offline or closed: keep showing the saved copy.
      });
    return () => ctrl.abort();
  }, [isOpen]);

  const subtotal = lines.reduce((n, l) => n + l.unitCents * l.quantity, 0);
  const savings = lines.reduce((n, l) => n + (l.listCents - l.unitCents) * l.quantity, 0);
  const hasSubscription = lines.some((l) => l.mode === "subscribe");

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      aria-labelledby="cart-title"
      className="cart-drawer"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="cart-title" className="flex items-center gap-2 text-lg font-bold font-plate">
            <ShoppingCart className="size-5" aria-hidden /> Your cart
          </h2>
          <button
            type="button"
            onClick={close}
            className="rounded-field p-2 text-housing-500 hover:bg-media-deep"
            aria-label="Close cart"
          >
            <X className="size-5" />
          </button>
        </header>

        {notices.length > 0 && (
          <ul
            role="status"
            className="space-y-1 border-b border-sediment/30 bg-sediment-100 px-5 py-3 text-sm text-sediment-700"
          >
            {notices.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-start justify-center gap-3 px-6">
            <p className="text-xl font-bold font-plate">Your cart is empty</p>
            <p className="text-housing-500">
              Search by appliance model, filter size or the part number on your old filter.
            </p>
            <Link href="/find" onClick={close} className="mt-2 btn btn-primary">
              Find my filter
            </Link>
          </div>
        ) : (
          <ul className="flex-1 divide-y divide-line overflow-y-auto px-5" aria-label="Items">
            {lines.map((l) => {
              const key = `${l.sku}:${l.mode}`;
              const setMode = (to: PurchaseMode) =>
                dispatch({ type: "setMode", sku: l.sku, mode: l.mode, to, unitCents: unitPriceCents(l.listCents, to) });
              return (
                <li key={key} className="py-4" data-testid="cart-line">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/products/${l.slug}?sku=${encodeURIComponent(l.sku)}`}
                        onClick={close}
                        className="font-semibold hover:underline"
                      >
                        {l.productName}
                      </Link>
                      <p className="text-sm text-housing-700">{l.variantName}</p>
                      <p className="text-xs text-housing-500 font-condensed">{l.sku}</p>
                    </div>
                    <p className="shrink-0 text-right font-semibold tabular-nums">
                      {formatCents(l.unitCents * l.quantity)}
                      {l.unitCents < l.listCents && (
                        <span className="block text-xs font-normal text-housing-500 line-through">
                          {formatCents(l.listCents * l.quantity)}
                        </span>
                      )}
                    </p>
                  </div>

                  <fieldset className="mt-3">
                    <legend className="sr-only">How to buy {l.productName}</legend>
                    <div className="grid grid-cols-2 gap-1 rounded-field bg-media-deep p-1 text-sm">
                      {(["once", "subscribe"] as const).map((m) => (
                        <label
                          key={m}
                          className={`cursor-pointer rounded-[6px] px-2 py-1.5 text-center has-focus-visible:outline-2 has-focus-visible:outline-clearwater ${l.mode === m ? "bg-white font-semibold shadow-sm" : "text-housing-500"}`}
                        >
                          <input
                            type="radio"
                            className="sr-only"
                            name={`mode-${uid}-${key}`}
                            checked={l.mode === m}
                            onChange={() => setMode(m)}
                          />
                          {m === "once" ? "One time" : `Subscribe, ${intervalText(l.intervalDays)}`}
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="mt-3 flex items-center justify-between">
                    <div className="flex items-center rounded-field border border-line bg-white">
                      <button
                        type="button"
                        className="grid size-9 place-items-center disabled:opacity-30"
                        onClick={() => dispatch({ type: "setQty", sku: l.sku, mode: l.mode, quantity: l.quantity - 1 })}
                        disabled={l.quantity <= 1}
                        aria-label={`One fewer ${l.productName}`}
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-label="Quantity">
                        {l.quantity}
                      </span>
                      <button
                        type="button"
                        className="grid size-9 place-items-center disabled:opacity-30"
                        onClick={() => dispatch({ type: "setQty", sku: l.sku, mode: l.mode, quantity: l.quantity + 1 })}
                        disabled={l.quantity >= MAX_LINE_QTY}
                        aria-label={`One more ${l.productName}`}
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: "remove", sku: l.sku, mode: l.mode })}
                      className="flex items-center gap-1 rounded-field px-2 py-1 text-sm text-housing-500 hover:text-alert"
                    >
                      <Trash2 className="size-4" aria-hidden /> Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {lines.length > 0 && (
          <footer className="border-t border-line bg-media px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between text-base">
                <dt>Subtotal</dt>
                <dd className="font-bold tabular-nums" data-testid="cart-subtotal">
                  {formatCents(subtotal)}
                </dd>
              </div>
              {savings > 0 && (
                <div className="flex justify-between text-clearwater-600">
                  <dt>Subscription savings</dt>
                  <dd className="tabular-nums">−{formatCents(savings)}</dd>
                </div>
              )}
            </dl>
            <p className="mt-2 text-xs leading-relaxed text-housing-500">
              Shipping and tax are added at checkout.
              {hasSubscription &&
                ` Subscriptions ship free on the Value plan. Hand delivery and replacement can be chosen in My filters for addresses ${SERVICE_AREA_TEXT}.`}
            </p>
            <button type="button" disabled className="mt-4 btn w-full btn-primary">
              Checkout opens soon
            </button>
            <p className="mt-2 text-center text-xs text-housing-500">
              Online payment is being set up. Your cart stays saved on this device.
            </p>
          </footer>
        )}
      </div>
    </dialog>
  );
}
