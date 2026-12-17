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
  RetryLater,
  saveSetupCard,
  type Outcome,
} from "./orders";
import { declineMessage } from "./decline";
import { recordWebhookCheck } from "./webhook-check";

/** The payment as markBillingPaid checks it. */
export const billingPayment = (pi: Stripe.PaymentIntent) => ({
  id: pi.id,
  amount: pi.amount_received ?? pi.amount,
  currency: pi.currency,
  customer: stripeId(pi.customer),
  attempt: /^\d{1,3}$/.test(pi.metadata?.attempt ?? "") ? Number(pi.metadata.attempt) : null,
});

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

/** The order a refunded charge paid for, from the charge's metadata or its payment's. */
async function refundedOrderId(charge: Stripe.Charge): Promise<string | null> {
  if (charge.metadata?.orderId) return charge.metadata.orderId;
  const pi = stripeId(charge.payment_intent);
  if (!pi) return null;
  return (await stripe().paymentIntents.retrieve(pi)).metadata?.orderId ?? null;
}

export type EventResult = "processed" | "duplicate" | "ignored" | "deferred";

/**
 * Applies a verified Stripe event once. The event id is stored in the same
 * transaction as its effects, so a retried delivery is a no-op and a failed one
 * leaves nothing half done (Stripe retries it). The webhook route has already
 * checked that the event is from the Stripe mode this site uses; each change
 * also checks the order's own mode.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<EventResult> {
  if (!HANDLED.has(event.type)) return "ignored";
  if (await db().stripeEvent.findUnique({ where: { id: event.id }, select: { id: true } })) return "duplicate";

  // Stripe is read before the transaction starts (no network calls inside one).
  let card: CardFields | null = null;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    card = await sessionCard(event.data.object);
  }
  const refundOrder = event.type === "charge.refunded" ? await refundedOrderId(event.data.object) : null;
  const today = isoDay(Date.now());
  const livemode = event.livemode;

  let duplicate = false;
  try {
    await db().$transaction(async (tx) => {
      // A second delivery at the same moment waits here for the first to commit, then records nothing.
      const recorded = await tx.stripeEvent.createMany({
        data: [{ id: event.id, type: event.type }],
        skipDuplicates: true,
      });
      if (recorded.count === 0) {
        duplicate = true;
        return;
      }
      switch (event.type) {
        case "checkout.session.completed":
        case "checkout.session.async_payment_succeeded": {
          const s = event.data.object;
          if (s.mode === "setup") await saveSetupCard(tx, s, card, livemode);
          else if (s.mode === "payment") await markCheckoutPaid(tx, s, card, { today, livemode });
          break;
        }
        case "checkout.session.async_payment_failed":
          await cancelCheckout(tx, event.data.object, "The bank payment didn't go through.", livemode);
          break;
        case "checkout.session.expired":
          // The admin's test event, or an abandoned checkout.
          if (!(await recordWebhookCheck(tx, event.data.object, event.id, livemode))) {
            await cancelCheckout(tx, event.data.object, null, livemode);
          }
          break;
        case "payment_intent.succeeded": {
          const pi = event.data.object;
          if (pi.metadata?.orderId)
            await markBillingPaid(tx, pi.metadata.orderId, billingPayment(pi), { today, livemode });
          break;
        }
        case "payment_intent.payment_failed": {
          const pi = event.data.object;
          if (pi.metadata?.orderId) {
            await markBillingFailed(tx, pi.metadata.orderId, pi.id, declineMessage(pi.last_payment_error), livemode);
          }
          break;
        }
        case "charge.refunded":
          await markRefunded(tx, event.data.object, refundOrder, livemode);
          break;
      }
    });
  } catch (err) {
    // Another delivery of the same event got there first.
    if ((err as { code?: string }).code === "P2002") return "duplicate";
    // Nothing was recorded; Stripe sends the event again later.
    if (err instanceof RetryLater) {
      console.info(`[webhook] ${event.type} ${event.id} deferred: ${err.message}`);
      return "deferred";
    }
    throw err;
  }
  return duplicate ? "duplicate" : "processed";
}

/**
 * The success page calls this so an order shows as paid even if the webhook
 * hasn't arrived yet. Same rules as the webhook; whichever runs second does nothing.
 */
export async function syncCheckoutSession(sessionId: string): Promise<Outcome> {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.mode !== "payment" || session.status !== "complete") return "waiting";
  const card = await sessionCard(session);
  return db().$transaction((tx) =>
    markCheckoutPaid(tx, session, card, { today: isoDay(Date.now()), livemode: session.livemode }),
  );
}

/** The account page calls this on return from saving a card, in case the webhook is still on its way. */
export async function syncSetupSession(sessionId: string, userId: string) {
  const session = await stripe().checkout.sessions.retrieve(sessionId);
  if (session.mode !== "setup" || session.status !== "complete" || session.metadata?.userId !== userId) return;
  const card = await sessionCard(session);
  await db().$transaction((tx) => saveSetupCard(tx, session, card, session.livemode));
}
