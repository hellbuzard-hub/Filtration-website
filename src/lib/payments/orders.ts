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
// arriving) changes nothing the second time.

type Tx = Prisma.TransactionClient;
export type Outcome = "paid" | "already" | "waiting" | "ignored";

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

/**
 * A Checkout payment went through: mark the order paid, start a subscription
 * for each "subscribe" line at the chosen address, and keep the card the
 * customer agreed to save for those subscriptions.
 */
export async function markCheckoutPaid(
  tx: Tx,
  session: Stripe.Checkout.Session,
  card: CardFields | null,
  today: string,
): Promise<Outcome> {
  const orderId = session.metadata?.orderId ?? session.client_reference_id;
  if (!orderId) return "ignored";
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: {
      id: true,
      kind: true,
      status: true,
      totalCents: true,
      userId: true,
      locationId: true,
      stripeCheckoutSessionId: true,
      lines: { select: { id: true, variantId: true, quantity: true, mode: true } },
    },
  });
  if (!order || order.kind !== "CHECKOUT") return "ignored";
  if (order.stripeCheckoutSessionId && order.stripeCheckoutSessionId !== session.id) {
    console.warn(`[orders] session ${session.id} doesn't match order ${order.id}`);
    return "ignored";
  }
  if (session.payment_status === "unpaid") return "waiting"; // bank payments confirm later

  const amountMatches = session.amount_total === order.totalCents && session.currency === "usd";
  const updated = await tx.order.updateMany({
    where: { id: order.id, status: { in: ["PENDING", "CANCELLED"] } },
    data: {
      status: "PAID",
      paidAt: new Date(),
      stripeCheckoutSessionId: session.id,
      stripePaymentIntentId: stripeId(session.payment_intent),
      email: session.customer_details?.email ?? undefined,
      shipTo: shipTo(session),
      // A paid order that was cancelled, or whose amount differs from ours, is checked before it ships.
      needsReview: !amountMatches || order.status === "CANCELLED",
      failureMessage: null,
    },
  });
  if (updated.count === 0) return "already";
  if (!amountMatches) console.error(`[orders] Stripe amount differs from order ${order.id}; flagged for review`);

  const subscribeLines = order.lines.filter((l) => l.mode === "SUBSCRIBE" && l.variantId);
  if (subscribeLines.length > 0) {
    const location =
      order.locationId && order.userId
        ? await tx.location.findFirst({
            where: { id: order.locationId, userId: order.userId },
            select: { id: true, industrialService: true },
          })
        : null;
    if (!location) {
      await tx.order.update({ where: { id: order.id }, data: { needsReview: true } });
    } else {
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
          },
          select: { id: true },
        });
        await tx.orderLine.update({ where: { id: line.id }, data: { subscriptionId: sub.id } });
      }
      if (card && order.userId) await tx.user.update({ where: { id: order.userId }, data: card });
    }
  }
  return "paid";
}

/** Checkout expired or a bank payment failed: the order won't be paid. */
export async function cancelCheckout(tx: Tx, session: Stripe.Checkout.Session, message: string | null) {
  const orderId = session.metadata?.orderId ?? session.client_reference_id;
  if (!orderId) return;
  await tx.order.updateMany({
    where: { id: orderId, kind: "CHECKOUT", status: "PENDING", stripeCheckoutSessionId: session.id },
    data: { status: "CANCELLED", failureMessage: message },
  });
}

/** A card saved on Stripe's page ("Add a card" in the account). */
export async function saveSetupCard(tx: Tx, session: Stripe.Checkout.Session, card: CardFields | null) {
  const userId = session.metadata?.userId;
  const customer = stripeId(session.customer);
  if (!userId || !customer || !card) return;
  // Only onto the account whose Stripe customer completed the setup.
  await tx.user.updateMany({ where: { id: userId, stripeCustomerId: customer }, data: card });
}

/**
 * A renewal or service charge went through: mark it paid, then move each
 * subscription on to its next shipment, or count the service month as paid.
 */
export async function markBillingPaid(tx: Tx, orderId: string, paymentIntentId: string, today: string) {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: { id: true, kind: true, billingKey: true, locationId: true, lines: { select: { subscriptionId: true } } },
  });
  if (!order || order.kind === "CHECKOUT") return false;
  const updated = await tx.order.updateMany({
    where: { id: order.id, status: { in: ["PENDING", "PAYMENT_FAILED"] } },
    data: { status: "PAID", paidAt: new Date(), stripePaymentIntentId: paymentIntentId, failureMessage: null },
  });
  if (updated.count === 0) return false;

  if (order.kind === "RENEWAL") {
    const ids = order.lines.flatMap((l) => (l.subscriptionId ? [l.subscriptionId] : []));
    const subs = await tx.subscription.findMany({
      where: { id: { in: ids } },
      select: { id: true, intervalDays: true, status: true },
    });
    for (const s of subs) {
      const next = afterShipment(today, s.intervalDays);
      await tx.subscription.update({
        where: { id: s.id },
        data: {
          installedOn: toDbDate(next.installedOn),
          ...(s.status === "ACTIVE" ? { nextShipOn: toDbDate(next.nextShipOn) } : {}),
        },
      });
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
  return true;
}

/** A renewal or service charge was declined. Ignored if a newer attempt has started. */
export async function markBillingFailed(tx: Tx, orderId: string, paymentIntentId: string | null, message: string) {
  await tx.order.updateMany({
    where: {
      id: orderId,
      kind: { in: ["RENEWAL", "SERVICE"] },
      status: "PENDING",
      ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}),
    },
    data: { status: "PAYMENT_FAILED", failureMessage: message.slice(0, 300) },
  });
}

/** A charge was refunded in full from the Stripe dashboard. */
export async function markRefunded(tx: Tx, charge: Stripe.Charge) {
  const pi = stripeId(charge.payment_intent);
  if (!pi || !charge.refunded) return;
  await tx.order.updateMany({ where: { stripePaymentIntentId: pi, status: "PAID" }, data: { status: "REFUNDED" } });
}
