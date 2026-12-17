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

/** The user's card on file for display, or null. */
export function cardSummary(u: {
  paymentMethodId: string | null;
  cardBrand: string | null;
  cardLast4: string | null;
  cardExpMonth: number | null;
  cardExpYear: number | null;
}): CardSummary | null {
  if (!u.paymentMethodId || !u.cardLast4) return null;
  return { brand: u.cardBrand ?? "", last4: u.cardLast4, expMonth: u.cardExpMonth ?? 0, expYear: u.cardExpYear ?? 0 };
}

/** The user's Stripe customer id, created on first use. */
export async function ensureCustomer(user: {
  id: string;
  email: string;
  name: string | null;
  stripeCustomerId: string | null;
}): Promise<string> {
  if (user.stripeCustomerId) return user.stripeCustomerId;
  // The idempotency key makes two requests at once get the same customer.
  const customer = await stripe().customers.create(
    { email: user.email, name: user.name ?? undefined, metadata: { userId: user.id } },
    { idempotencyKey: `customer:${user.id}` },
  );
  const saved = await db().user.updateMany({
    where: { id: user.id, stripeCustomerId: null },
    data: { stripeCustomerId: customer.id },
  });
  if (saved.count) return customer.id;
  const current = await db().user.findUniqueOrThrow({ where: { id: user.id }, select: { stripeCustomerId: true } });
  return current.stripeCustomerId ?? customer.id;
}
