import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { priceCart } from "@/lib/cart/price-cart";
import { shippingCents } from "@/lib/cart/shipping";
import type { CheckoutRequest, PricedCart } from "@/lib/cart/pricing";
import { checkoutExpiresAt } from "@/lib/checkout/expiry";
import { ensureCustomer } from "@/lib/payments/card";
import { intervalText } from "@/lib/subscriptions/schedule";
import { logError } from "@/lib/log";

export type CheckoutResult =
  | { ok: true; url: string; orderId: string }
  | {
      ok: false;
      status: number;
      error: string;
      /** Set when prices or items changed: the cart as it now stands. */
      cart?: PricedCart & { shippingCents: number; totalCents: number };
    };

/**
 * Prices the cart from the database, records a pending order, and opens a
 * Stripe Checkout session for exactly that amount. Card details are entered on
 * Stripe's page and never reach this server.
 */
export async function startCheckout(
  input: CheckoutRequest,
  userId: string | null,
  /** The Stripe mode payments are in; the order is tagged with it. */
  livemode: boolean,
): Promise<CheckoutResult> {
  const priced = await priceCart(input.items);
  const hasSubscription = priced.lines.some((l) => l.mode === "subscribe");
  const shipping = shippingCents(priced.subtotalCents, hasSubscription);
  const total = priced.subtotalCents + shipping;

  if (priced.lines.length === 0 && priced.removed.length === 0) {
    return { ok: false, status: 400, error: "Your cart is empty." };
  }
  if (priced.removed.length > 0 || total !== input.expectedTotalCents) {
    return {
      ok: false,
      status: 409,
      error: "Your cart changed since you opened checkout. Check the new total, then pay.",
      cart: { ...priced, shippingCents: shipping, totalCents: total },
    };
  }
  if (hasSubscription && !userId) {
    return { ok: false, status: 401, error: "Sign in to start a subscription, so you can manage it later." };
  }

  const user = userId
    ? await db().user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, stripeCustomerId: true, stripeLivemode: true },
      })
    : null;
  if (userId && !user) return { ok: false, status: 401, error: "Your session ended. Sign in again." };

  // Ownership is part of the query: another customer's address finds nothing.
  const location =
    input.locationId && user
      ? await db().location.findFirst({ where: { id: input.locationId, userId: user.id } })
      : null;
  if (input.locationId && !location) return { ok: false, status: 400, error: "Choose one of your saved addresses." };
  if (hasSubscription && !location) {
    return { ok: false, status: 400, error: "Choose the address your subscription ships to." };
  }

  const order = await db().order.create({
    data: {
      userId: user?.id ?? null,
      locationId: location?.id ?? null,
      kind: "CHECKOUT",
      livemode,
      email: user?.email ?? null,
      subtotalCents: priced.subtotalCents,
      shippingCents: shipping,
      totalCents: total,
      lines: {
        create: priced.lines.map((l) => ({
          variantId: l.variantId,
          sku: l.sku,
          name: `${l.productName}, ${l.variantName}`,
          quantity: l.quantity,
          unitCents: l.unitCents,
          mode: l.mode === "subscribe" ? "SUBSCRIBE" : "ONCE",
          plan: l.mode === "subscribe" ? (location?.industrialService ? "INDUSTRIAL" : "VALUE") : null,
          totalCents: l.lineCents,
        })),
      },
    },
    select: { id: true, number: true },
  });

  const site = env("NEXT_PUBLIC_SITE_URL").replace(/\/$/, "");
  let session;
  try {
    const customer = user ? await ensureCustomer(user, livemode) : undefined;
    session = await stripe().checkout.sessions.create(
      {
        mode: "payment",
        client_reference_id: order.id,
        metadata: { orderId: order.id },
        customer,
        line_items: priced.lines.map((l) => ({
          quantity: l.quantity,
          price_data: {
            currency: "usd",
            unit_amount: l.unitCents,
            product_data: {
              name: `${l.productName}, ${l.variantName}`.slice(0, 250),
              description:
                l.mode === "subscribe" ? `Subscription, replaced ${intervalText(l.intervalDays)}` : undefined,
              metadata: { sku: l.sku },
            },
          },
        })),
        shipping_options: [
          {
            shipping_rate_data: {
              type: "fixed_amount",
              display_name: shipping === 0 ? "Free shipping" : "Standard shipping",
              fixed_amount: { amount: shipping, currency: "usd" },
              delivery_estimate: {
                minimum: { unit: "business_day", value: 3 },
                maximum: { unit: "business_day", value: 7 },
              },
            },
          },
        ],
        // Saved addresses ship where the customer chose; otherwise Stripe asks.
        ...(location ? {} : { shipping_address_collection: { allowed_countries: ["US"] } }),
        // Subscriptions keep the card for later shipments, so only cards are offered.
        ...(hasSubscription ? { allowed_payment_method_types: ["card"] } : {}),
        payment_intent_data: {
          description: `Filtronix order ${order.number}`,
          metadata: { orderId: order.id },
          ...(hasSubscription ? { setup_future_usage: "off_session" as const } : {}),
          ...(location && {
            shipping: {
              name: (user?.name ?? location.name).slice(0, 100),
              address: {
                line1: location.line1,
                line2: location.line2 ?? undefined,
                city: location.city,
                state: location.region,
                postal_code: location.postalCode,
                country: "US",
              },
            },
          }),
        },
        success_url: `${site}/checkout/success?order=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${site}/checkout?cancelled=1`,
        // Stripe expires the session about 35 minutes from now; the order is then cancelled.
        expires_at: checkoutExpiresAt(Date.now()),
      },
      { idempotencyKey: `checkout:${order.id}` },
    );
  } catch (err) {
    logError("[checkout] Stripe session failed", err);
    await db().order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
    return { ok: false, status: 502, error: "We couldn't open the payment page. Try again in a moment." };
  }
  if (!session.url) {
    await db().order.update({ where: { id: order.id }, data: { status: "CANCELLED" } });
    return { ok: false, status: 502, error: "We couldn't open the payment page. Try again in a moment." };
  }

  await db().order.update({ where: { id: order.id }, data: { stripeCheckoutSessionId: session.id } });
  return { ok: true, url: session.url, orderId: order.id };
}
