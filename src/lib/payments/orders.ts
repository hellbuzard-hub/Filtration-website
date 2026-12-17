import "server-only";
import type Stripe from "stripe";
import type { Prisma } from "@/generated/prisma/client";
import { stripeId } from "@/lib/stripe";
import { placeCategory } from "@/lib/catalog/divisions";
import { toDbDate } from "@/lib/data/subscriptions";
import { afterShipment, isoDay } from "@/lib/subscriptions/schedule";
import { periodFromServiceKey, serviceDueOn } from "@/lib/billing/rules";
import type { CardFields } from "./card";

// Order state changes. Each takes a transaction so a webhook can record its
// event id and its effects together. Every change is guarded by the status it
// expects, so a repeat (a webhook retry, the success page and the webhook both
// arriving) changes nothing the second time. Each is also given the Stripe
// mode of the event or object it acts on (livemode), and leaves records from
// the other mode alone: a sandbox event can't touch a live order.

type Tx = Prisma.TransactionClient;
export type Outcome = "paid" | "held" | "already" | "waiting" | "ignored";

/** Thrown when an event arrives before one it depends on; the webhook answers with an error so Stripe sends it again later. */
export class RetryLater extends Error {
  override name = "RetryLater";
}

const modeName = (livemode: boolean) => (livemode ? "live" : "test");

const shipTo = (s: Stripe.Checkout.Session) => {
  const d = s.collected_information?.shipping_details;
  if (!d?.address) return undefined;
  const a = d.address;
  return {
    name: d.name,
    line1: a.line1,
    line2: a.line2,
    city: a.city,
    state: a.state,
    postalCode: a.postal_code,
    country: a.country,
  };
};

/** Why a payment is kept but held for a person to check. Staff only. */
export type ReviewReason =
  | "amount_mismatch"
  | "currency_mismatch"
  | "customer_mismatch"
  | "payment_mismatch"
  | "paid_after_cancel"
  | "held_for_review"
  | "charge_unknown"
  | "no_location"
  | "refund_mismatch";

/**
 * A Checkout payment went through. Normally: mark the order paid, start a
 * subscription for each "subscribe" line at the chosen address, and keep the
 * card the customer agreed to save for those subscriptions.
 *
 * The payment is always recorded, but nothing is fulfilled (no subscriptions,
 * no card change) and the order is held for review when the amount, currency
 * or customer differs from the order, the order was already flagged, or it was
 * cancelled first. The cancelled and flagged cases are part of the update's
 * own condition, so a cancellation that lands at the same moment can't slip
 * past the hold.
 */
export async function markCheckoutPaid(
  tx: Tx,
  session: Stripe.Checkout.Session,
  card: CardFields | null,
  { today, livemode }: { today: string; livemode: boolean },
): Promise<Outcome> {
  const orderId = session.metadata?.orderId ?? session.client_reference_id;
  if (!orderId) return "ignored";
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      kind: true,
      totalCents: true,
      userId: true,
      locationId: true,
      livemode: true,
      needsReview: true,
      reviewReason: true,
      stripeCheckoutSessionId: true,
      user: { select: { stripeCustomerId: true, stripeLivemode: true } },
      lines: { select: { id: true, variantId: true, quantity: true, mode: true } },
    },
  });
  if (!order || order.kind !== "CHECKOUT") return "ignored";
  if (order.livemode !== livemode) {
    console.warn(
      `[orders] ${modeName(livemode)} session ${session.id} names ${modeName(order.livemode)} order ${order.id}; ignored`,
    );
    return "ignored";
  }
  if (session.payment_status === "unpaid") return "waiting"; // bank payments confirm later
  if (order.stripeCheckoutSessionId && order.stripeCheckoutSessionId !== session.id) {
    // Paid on a session this order didn't open: someone checks it.
    console.error(`[orders] paid session ${session.id} doesn't match order ${order.id}; flagged for review`);
    await tx.order.updateMany({
      where: { id: order.id, needsReview: false },
      data: { needsReview: true, reviewReason: "payment_mismatch" },
    });
    return "held";
  }

  const customer = stripeId(session.customer);
  const reason: ReviewReason | null = order.needsReview
    ? ((order.reviewReason as ReviewReason | null) ?? "held_for_review")
    : session.currency !== "usd"
      ? "currency_mismatch"
      : session.amount_total !== order.totalCents
        ? "amount_mismatch"
        : order.userId &&
            (!customer || customer !== order.user?.stripeCustomerId || order.user?.stripeLivemode !== livemode)
          ? "customer_mismatch"
          : null;
  const paid = {
    status: "PAID" as const,
    paidAt: new Date(),
    stripeCheckoutSessionId: session.id,
    stripePaymentIntentId: stripeId(session.payment_intent),
    email: session.customer_details?.email ?? undefined,
    shipTo: shipTo(session),
    failureMessage: null,
  };
  const base = { id: order.id, livemode, kind: "CHECKOUT" as const };

  if (!reason) {
    const clean = await tx.order.updateMany({ where: { ...base, status: "PENDING", needsReview: false }, data: paid });
    if (clean.count) return fulfilCheckout(tx, order, card, customer, today);
  }
  // Still unpaid but not clean: cancelled first, flagged, or not what we expected.
  const afterCancel = await tx.order.updateMany({
    where: { ...base, status: "CANCELLED" },
    data: { ...paid, needsReview: true, reviewReason: reason ?? "paid_after_cancel" },
  });
  const held =
    afterCancel.count ||
    (
      await tx.order.updateMany({
        where: { ...base, status: "PENDING" },
        data: { ...paid, needsReview: true, reviewReason: reason ?? "held_for_review" },
      })
    ).count;
  if (!held) return "already";
  console.warn(`[orders] order ${order.id} is paid and held for review (${reason ?? "paid_after_cancel"})`);
  return "held";
}

/** Starts the subscriptions a clean checkout paid for and keeps its card. */
async function fulfilCheckout(
  tx: Tx,
  order: {
    id: string;
    userId: string | null;
    locationId: string | null;
    livemode: boolean;
    lines: { id: string; variantId: string | null; quantity: number; mode: "ONCE" | "SUBSCRIBE" }[];
  },
  card: CardFields | null,
  customer: string | null,
  today: string,
): Promise<Outcome> {
  const subscribeLines = order.lines.filter((l) => l.mode === "SUBSCRIBE" && l.variantId);
  if (subscribeLines.length === 0) return "paid";
  const location =
    order.locationId && order.userId
      ? await tx.location.findFirst({
          where: { id: order.locationId, userId: order.userId },
          select: { id: true, industrialService: true },
        })
      : null;
  if (!location) {
    await tx.order.update({ where: { id: order.id }, data: { needsReview: true, reviewReason: "no_location" } });
    console.warn(`[orders] order ${order.id} is paid and held for review (no_location)`);
    return "held";
  }
  const variants = await tx.variant.findMany({
    where: { id: { in: subscribeLines.map((l) => l.variantId!) } },
    select: { id: true, product: { select: { name: true, category: true, ratedDays: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  for (const line of subscribeLines) {
    const v = byId.get(line.variantId!);
    if (!v) continue;
    // This order is the first shipment; the schedule runs from today.
    const next = afterShipment(today, v.product.ratedDays);
    const sub = await tx.subscription.create({
      data: {
        locationId: location.id,
        variantId: v.id,
        label: placeCategory(v.product.category)?.category.installedIn ?? v.product.name.slice(0, 60),
        quantity: line.quantity,
        plan: location.industrialService ? "INDUSTRIAL" : "VALUE",
        intervalDays: v.product.ratedDays,
        installedOn: toDbDate(next.installedOn),
        nextShipOn: toDbDate(next.nextShipOn),
        livemode: order.livemode,
      },
      select: { id: true },
    });
    await tx.orderLine.update({ where: { id: line.id }, data: { subscriptionId: sub.id } });
  }
  // The card goes on the account only if it was saved to that account's Stripe customer.
  if (card && order.userId && customer) {
    await tx.user.updateMany({
      where: { id: order.userId, stripeCustomerId: customer, stripeLivemode: order.livemode },
      data: card,
    });
  }
  return "paid";
}

/** Checkout expired or a bank payment failed: the order won't be paid. A paid order is left as it is. */
export async function cancelCheckout(
  tx: Tx,
  session: Stripe.Checkout.Session,
  message: string | null,
  livemode: boolean,
) {
  const orderId = session.metadata?.orderId ?? session.client_reference_id;
  if (!orderId) return;
  await tx.order.updateMany({
    where: { id: orderId, kind: "CHECKOUT", livemode, status: "PENDING", stripeCheckoutSessionId: session.id },
    data: { status: "CANCELLED", failureMessage: message },
  });
}

/** A card saved on Stripe's page ("Add a card" in the account). */
export async function saveSetupCard(
  tx: Tx,
  session: Stripe.Checkout.Session,
  card: CardFields | null,
  livemode: boolean,
) {
  const userId = session.metadata?.userId;
  const customer = stripeId(session.customer);
  if (!userId || !customer || !card) return;
  // Only onto the account whose Stripe customer, in this mode, completed the setup.
  await tx.user.updateMany({ where: { id: userId, stripeCustomerId: customer, stripeLivemode: livemode }, data: card });
}

/** A successful renewal or service payment, as Stripe reported it. */
export type BillingPayment = {
  id: string;
  /** Amount received, in cents. */
  amount: number;
  currency: string;
  /** The Stripe customer charged. */
  customer: string | null;
  /** The attempt number the site put in the payment's metadata, if known. */
  attempt: number | null;
};

/**
 * A renewal or service charge went through. Only a payment that matches what
 * the site charged (amount, currency, the account's Stripe customer, and the
 * attempt in flight, by payment id or attempt number) moves each subscription
 * on to its next shipment or counts the service month as paid. Any other
 * payment for the order is recorded and held for review: nothing advances,
 * and the next billing run won't charge it again. A payment that arrives
 * after the order was cancelled (an ended service contract) is held too.
 */
export async function markBillingPaid(
  tx: Tx,
  orderId: string,
  payment: BillingPayment,
  { today, livemode }: { today: string; livemode: boolean },
): Promise<Outcome> {
  const paid = { status: "PAID" as const, paidAt: new Date(), failureMessage: null };
  const base = { id: orderId, livemode, kind: { in: ["RENEWAL" as const, "SERVICE" as const] } };

  // Every check is part of the update's condition, so a new attempt or a
  // re-priced draft at the same moment can't slip past it.
  const clean =
    payment.currency === "usd" && payment.customer
      ? await tx.order.updateMany({
          where: {
            ...base,
            status: { in: ["PENDING", "PAYMENT_FAILED"] },
            needsReview: false,
            totalCents: payment.amount,
            user: { stripeCustomerId: payment.customer, stripeLivemode: livemode },
            OR: [
              { stripePaymentIntentId: payment.id },
              ...(payment.attempt ? [{ stripePaymentIntentId: null, attempts: payment.attempt }] : []),
            ],
          },
          data: { ...paid, stripePaymentIntentId: payment.id },
        })
      : { count: 0 };
  if (clean.count) {
    await advanceBilling(tx, orderId, today);
    return "paid";
  }

  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      kind: true,
      livemode: true,
      status: true,
      totalCents: true,
      attempts: true,
      needsReview: true,
      reviewReason: true,
      stripePaymentIntentId: true,
      user: { select: { stripeCustomerId: true, stripeLivemode: true } },
    },
  });
  if (!order || order.kind === "CHECKOUT") return "ignored";
  if (order.livemode !== livemode) {
    console.warn(
      `[orders] ${modeName(livemode)} charge ${payment.id} names ${modeName(order.livemode)} order ${orderId}; ignored`,
    );
    return "ignored";
  }
  if (order.status === "PAID" || order.status === "REFUNDED") return "already";

  const samePayment =
    payment.id === order.stripePaymentIntentId ||
    (!order.stripePaymentIntentId && payment.attempt !== null && payment.attempt === order.attempts);
  const reason: ReviewReason = order.needsReview
    ? ((order.reviewReason as ReviewReason | null) ?? "held_for_review")
    : order.status === "CANCELLED"
      ? "paid_after_cancel"
      : payment.currency !== "usd"
        ? "currency_mismatch"
        : payment.amount !== order.totalCents
          ? "amount_mismatch"
          : !payment.customer ||
              payment.customer !== order.user?.stripeCustomerId ||
              order.user?.stripeLivemode !== livemode
            ? "customer_mismatch"
            : !samePayment
              ? "payment_mismatch"
              : "held_for_review";
  const held = await tx.order.updateMany({
    where: { ...base, status: order.status },
    data: {
      ...paid,
      needsReview: true,
      reviewReason: reason,
      // The attempt's own payment id stays; a different payment is named in the log.
      ...(order.stripePaymentIntentId ? {} : { stripePaymentIntentId: payment.id }),
    },
  });
  if (!held.count) return "already";
  console.error(`[orders] payment ${payment.id} for order ${orderId} is held for review (${reason})`);
  return "held";
}

/** After a matching payment: the subscriptions move on to their next shipment, or the service month counts. */
async function advanceBilling(tx: Tx, orderId: string, today: string) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    select: { kind: true, billingKey: true, locationId: true, lines: { select: { subscriptionId: true } } },
  });
  if (order.kind === "RENEWAL") {
    const ids = order.lines.flatMap((l) => (l.subscriptionId ? [l.subscriptionId] : []));
    const subs = await tx.subscription.findMany({
      where: { id: { in: ids } },
      select: { id: true, intervalDays: true },
    });
    for (const s of subs) {
      const next = afterShipment(today, s.intervalDays);
      const installedOn = toDbDate(next.installedOn);
      // The status is part of each update's condition, so a filter paused or
      // cancelled while this payment was settling never gets a next shipment.
      await tx.subscription.updateMany({
        where: { id: s.id, status: "ACTIVE" },
        data: { installedOn, nextShipOn: toDbDate(next.nextShipOn) },
      });
      await tx.subscription.updateMany({ where: { id: s.id, status: { not: "ACTIVE" } }, data: { installedOn } });
    }
  } else if (order.locationId && order.billingKey) {
    const loc = await tx.location.findUnique({
      where: { id: order.locationId },
      select: { industrialService: true, serviceStartedOn: true, servicePaidMonths: true },
    });
    const due =
      loc &&
      serviceDueOn({
        industrialService: loc.industrialService,
        serviceStartedOn: loc.serviceStartedOn ? isoDay(loc.serviceStartedOn.getTime()) : null,
        servicePaidMonths: loc.servicePaidMonths,
      });
    // Only the month this order was for; a late payment for an ended contract changes nothing.
    if (due && due === periodFromServiceKey(order.billingKey)) {
      await tx.location.update({ where: { id: order.locationId }, data: { servicePaidMonths: { increment: 1 } } });
    }
  }
}

/** A renewal or service charge was declined. Ignored if a newer attempt has started. */
export async function markBillingFailed(
  tx: Tx,
  orderId: string,
  paymentIntentId: string | null,
  message: string,
  livemode: boolean,
) {
  await tx.order.updateMany({
    where: {
      id: orderId,
      kind: { in: ["RENEWAL", "SERVICE"] },
      livemode,
      status: "PENDING",
      ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
    },
    data: { status: "PAYMENT_FAILED", failureMessage: message.slice(0, 300) },
  });
  // A charge that was already under way when its filters were cancelled isn't retried.
  await dropCancelledRenewals(tx, { id: orderId, livemode });
}

/**
 * Unpaid renewals (never tried, or declined and waiting to retry) whose
 * filters have all been cancelled have nothing left to send, so they're
 * cancelled too. A charge in flight or a paid order is never changed.
 */
export async function dropCancelledRenewals(tx: Tx, where: Prisma.OrderWhereInput) {
  const r = await tx.order.updateMany({
    where: {
      AND: [
        where,
        {
          kind: "RENEWAL",
          OR: [{ status: "PAYMENT_FAILED" }, { status: "PENDING", attempts: 0 }],
          lines: { some: {}, every: { subscription: { status: "CANCELLED" } } },
        },
      ],
    },
    data: { status: "CANCELLED" },
  });
  return r.count;
}

/**
 * A charge was refunded from the Stripe dashboard. A full refund marks the
 * order refunded; a partial one changes nothing here. orderId is the order
 * named in the payment's metadata, if any.
 */
export async function markRefunded(
  tx: Tx,
  charge: Stripe.Charge,
  orderId: string | null,
  livemode: boolean,
): Promise<"refunded" | "already" | "partial" | "flagged" | "ignored"> {
  const pi = stripeId(charge.payment_intent);
  if (!pi) return "ignored";
  if (!charge.refunded) return "partial";
  const done = await tx.order.updateMany({
    where: { stripePaymentIntentId: pi, livemode, status: "PAID" },
    data: { status: "REFUNDED" },
  });
  if (done.count) return "refunded";

  const select = { id: true, status: true, livemode: true } as const;
  const order = orderId
    ? await tx.order.findUnique({ where: { id: orderId }, select })
    : await tx.order.findUnique({ where: { stripePaymentIntentId: pi }, select });
  if (!order || order.livemode !== livemode) return "ignored";
  if (order.status === "REFUNDED") return "already";
  if (order.status === "PAID") {
    // Paid with a different charge than the one refunded: someone checks it.
    await tx.order.update({ where: { id: order.id }, data: { needsReview: true, reviewReason: "refund_mismatch" } });
    return "flagged";
  }
  // Stripe doesn't promise order: the refund came before the payment it undoes.
  throw new RetryLater(`refund of ${pi} arrived before its payment was recorded`);
}
