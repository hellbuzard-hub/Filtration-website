import "server-only";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import type { CardSummary } from "./card-label";

/** The fields saved on a user for a card. Other payment method types aren't kept for renewals. */
export function cardFields(pm: Stripe.PaymentMethod | string | null | undefined) {
  if (!pm || typeof pm === "string" || pm.type !== "card" || !pm.card) return null;
  return {
    paymentMethodId: pm.id,
    cardBrand: pm.card.brand,
    cardLast4: pm.card.last4.slice(-4),
    cardExpMonth: pm.card.exp_month,
    cardExpYear: pm.card.exp_year,
  };
}
export type CardFields = NonNullable<ReturnType<typeof cardFields>>;

/** The card fields a user row needs for cardSummary. */
export const cardSelect = {
  paymentMethodId: true,
  cardBrand: true,
  cardLast4: true,
  cardExpMonth: true,
  cardExpYear: true,
  stripeLivemode: true,
} as const;

/**
 * The user's card on file for display, or null. A card saved in the other
 * Stripe mode (a sandbox card once the site is live) doesn't count: it can't
 * be charged.
 */
export function cardSummary(
  u: {
    paymentMethodId: string | null;
    cardBrand: string | null;
    cardLast4: string | null;
    cardExpMonth: number | null;
    cardExpYear: number | null;
    stripeLivemode: boolean;
  },
  livemode: boolean,
): CardSummary | null {
  if (!u.paymentMethodId || !u.cardLast4 || u.stripeLivemode !== livemode) return null;
  return { brand: u.cardBrand ?? "", last4: u.cardLast4, expMonth: u.cardExpMonth ?? 0, expYear: u.cardExpYear ?? 0 };
}

/** Clears a saved card, for when its Stripe customer is replaced. */
const noCard = {
  paymentMethodId: null,
  cardBrand: null,
  cardLast4: null,
  cardExpMonth: null,
  cardExpYear: null,
} as const;

/**
 * The user's Stripe customer in the given mode, created on first use. A
 * customer from the other mode (say, made while testing in a sandbox) is
 * replaced, and the card saved on it is dropped.
 */
export async function ensureCustomer(
  user: { id: string; email: string; name: string | null; stripeCustomerId: string | null; stripeLivemode: boolean },
  livemode: boolean,
): Promise<string> {
  if (user.stripeCustomerId && user.stripeLivemode === livemode) return user.stripeCustomerId;
  // The idempotency key makes two requests at once get the same customer.
  // Stripe keeps keys per mode, so each mode gets its own customer.
  const customer = await stripe().customers.create(
    { email: user.email, name: user.name ?? undefined, metadata: { userId: user.id } },
    { idempotencyKey: `customer:${user.id}` },
  );
  // Compare-and-set on the customer this request saw, so a concurrent request keeps its result.
  const saved = await db().user.updateMany({
    where: { id: user.id, stripeCustomerId: user.stripeCustomerId },
    data: { stripeCustomerId: customer.id, stripeLivemode: livemode, ...(user.stripeCustomerId ? noCard : {}) },
  });
  if (saved.count) return customer.id;
  const current = await db().user.findUniqueOrThrow({
    where: { id: user.id },
    select: { stripeCustomerId: true, stripeLivemode: true },
  });
  if (current.stripeCustomerId && current.stripeLivemode === livemode) return current.stripeCustomerId;
  throw new Error(`couldn't save a Stripe customer for user ${user.id}`);
}
