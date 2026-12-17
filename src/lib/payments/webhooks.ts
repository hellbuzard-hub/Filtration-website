import "server-only";
import type Stripe from "stripe";
import { db } from "@/lib/db";
import { stripe, stripeId } from "@/lib/stripe";
import { isoDay } from "@/lib/subscriptions/schedule";
import { cardFields, type CardFields } from "./card";
import {
  cancelCheckout,
  markBillingFailed,
  markBillingPaid,
  markCheckoutPaid,
  markRefunded,
  saveSetupCard,
  type Outcome,
} from "./orders";
import { declineMessage } from "./decline";

const HANDLED = new Set<string>([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.async_payment_failed",
  "checkout.session.expired",
  "payment_intent.succeeded",
  "payment_intent.payment_failed",
  "charge.refunded",
]);

/**
 * The card a completed Checkout session used, read from Stripe before the
 * database transaction starts (no network calls inside a transaction).
 */
async function sessionCard(session: Stripe.Checkout.Session): Promise<CardFields | null> {
  if (session.mode === "setup") {
    const id = stripeId(session.setup_intent);
    if (!id) return null;
    const si = await stripe().setupIntents.retrieve(id, { expand: ["payment_method"] });
    return cardFields(si.payment_method);
  }
  // Only signed-in customers have a Stripe customer to keep a card on.
  const pi = stripeId(session.payment_intent);
  if (session.mode !== "payment" || !session.customer || !pi) return null;
  const intent = await stripe().paymentIntents.retrieve(pi, { expand: ["payment_method"] });
  return cardFields(intent.payment_method);
}

/**
 * Applies a verified Stripe event once. The event id is stored in the same
 * transaction as its effects, so a retried delivery is a no-op and a failed one
 * leaves nothing half done (Stripe retries it).
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<"processed" | "duplicate" | "ignored"> {
  if (!HANDLED.has(event.type)) return "ignored";
  if (await db().stripeEvent.findUnique({ where: { id: event.id }, select: { id: true } })) return "duplicate";

  let card: CardFields | null = null;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    card = await sessionCard(event.data.object);
  }
  const today = isoDay(Date.now());

  try {
    await db().$transaction(async (tx) => {
      await tx.stripeEvent.create({ data: { id: event.id, type: event.type } });
      switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
          const s = event.data.object;
          if (s.mode === "setup") await saveSetupCard(tx, s, card);
          else if (s.mode === "payment") await markCheckoutPaid(tx, s, card, today);
          break;
        }
        case "checkout.session.async_payment_failed":
          await cancelCheckout(tx, event.data.object, "The bank payment didn't go through.");
          break;
        case "checkout.session.expired":
          await cancelCheckout(tx, event.data.object, null);
          break;
        case "payment_intent.succeeded": {
          const pi = event.data.object;
          if (pi.metadata?.orderId) await markBillingPaid(tx, pi.metadata.orderId, pi.id, today);
          break;
        }
        case "payment_intent.payment_failed": {
          const pi = event.data.object;
          if (pi.metadata?.orderId) {
            await markBillingFailed(tx, pi.metadata.orderId, pi.id, declineMessage(pi.last_payment_error));
          }
          break;
        }
        case "charge.refunded":
          await markRefunded(tx, event.data.object);
          break;
      }
    });
  } catch (err) {
    // Another delivery of the same event got there first.
    if ((err as { code?: string }).code === "P2002") return "duplicate";
    throw err;
  }
  return "processed";
}

/**
 * The success page calls this so an order shows as paid even if the webhook
 * hasn't arrived yet. Same rules as the webhook; whichever runs second does nothing.
 */
export async function syncCheckoutSession(sessionId: string): Promise<Outcome> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.mode !== "payment" || session.status !== "complete") return "waiting";
  const card = await sessionCard(session);
  return db().$transaction((tx) => markCheckoutPaid(tx, session, card, isoDay(Date.now())));
}

/** The account page calls this on return from saving a card, in case the webhook is still on its way. */
export async function syncSetupSession(sessionId: string, userId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.mode !== "setup" || session.status !== "complete" || session.metadata?.userId !== userId) return;
  const card = await sessionCard(session);
  await db().$transaction((tx) => saveSetupCard(tx, session, card));
}
