import "server-only";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { PLAN_FROM_DB, PLAN_TO_DB, toDbDate } from "@/lib/data/subscriptions";
import { declineMessage } from "@/lib/payments/decline";
import { markBillingFailed, markBillingPaid } from "@/lib/payments/orders";
import { isoDay } from "@/lib/subscriptions/schedule";
import {
  dueShipments,
  renewalDraft,
  serviceDraft,
  serviceDueOn,
  serviceKey,
  shouldRetry,
  type DueItem,
  type Draft,
} from "./rules";

// The billing run: charges the card on file for every subscription shipment
// that has come due, and for each month of Industrial service. A scheduler
// calls it once a day (POST /api/billing/run, or `npm run billing:run`).
//
// Safe to run more than once: each shipment or service month has one order
// (unique billingKey), each charge attempt is claimed with a compare-and-set
// on the attempt count, and Stripe sees one idempotency key per attempt.

export type BillingSummary = { paid: number; failed: number; waiting: number; skipped: number; flagged: number };
type Result = Exclude<keyof BillingSummary, "flagged">;

type Payer = { email: string; customerId: string | null; paymentMethodId: string | null };
type Job = { key: string; kind: "RENEWAL" | "SERVICE"; locationId: string; userId: string; draft: Draft };

const orderSelect = { id: true, number: true, attempts: true, totalCents: true } as const;
type BillableOrder = { id: string; number: number; attempts: number; totalCents: number };

export async function runBilling(today: string): Promise<BillingSummary> {
  const summary: BillingSummary = { paid: 0, failed: 0, waiting: 0, skipped: 0, flagged: await flagStuckAttempts() };
  const payers = new Map<string, Payer | null>();
  const payer = async (userId: string) => {
    if (!payers.has(userId)) payers.set(userId, await loadPayer(userId));
    return payers.get(userId) ?? null;
  };
  const run = async (job: Job) => {
    const p = await payer(job.userId);
    const result: Result = p ? await bill(job, p, today) : "skipped";
    summary[result]++;
  };

  // Subscription shipments due today or earlier.
  const subs = await db().subscription.findMany({
    where: {
      status: "ACTIVE",
      nextShipOn: { lte: toDbDate(today) },
      variant: { active: true, product: { active: true } },
    },
    select: {
      id: true,
      locationId: true,
      variantId: true,
      quantity: true,
      plan: true,
      nextShipOn: true,
      variant: { select: { sku: true, name: true, priceCents: true, product: { select: { name: true } } } },
      location: { select: { userId: true } },
    },
    orderBy: { nextShipOn: "asc" },
  });
  const owner = new Map(subs.map((s) => [s.locationId, s.location.userId]));
  const items: DueItem[] = subs.map((s) => ({
    subscriptionId: s.id,
    locationId: s.locationId,
    variantId: s.variantId,
    sku: s.variant.sku,
    name: `${s.variant.product.name}, ${s.variant.name}`,
    nextShipOn: isoDay(s.nextShipOn!.getTime()),
    plan: PLAN_FROM_DB[s.plan],
    quantity: s.quantity,
    listCents: s.variant.priceCents,
  }));
  for (const shipment of dueShipments(items, today)) {
    await run({
      key: shipment.key,
      kind: "RENEWAL",
      locationId: shipment.locationId,
      userId: owner.get(shipment.locationId)!,
      draft: renewalDraft(shipment),
    });
  }

  // Industrial service months.
  const sites = await db().location.findMany({
    where: { industrialService: true, serviceStartedOn: { not: null } },
    select: siteSelect,
  });
  for (const site of sites) {
    const job = serviceJob(site, today);
    if (job) await run(job);
  }
  return summary;
}

/** Charges the first month as soon as Industrial service starts, rather than at the next run. */
export async function billServiceNow(locationId: string, today: string): Promise<Result> {
  const site = await db().location.findUnique({ where: { id: locationId }, select: siteSelect });
  const job = site && serviceJob(site, today);
  if (!job) return "skipped";
  const payer = await loadPayer(job.userId);
  return payer ? bill(job, payer, today) : "skipped";
}

const siteSelect = {
  id: true,
  userId: true,
  industrialService: true,
  serviceStartedOn: true,
  servicePaidMonths: true,
} as const;

function serviceJob(
  site: {
    id: string;
    userId: string;
    industrialService: boolean;
    serviceStartedOn: Date | null;
    servicePaidMonths: number;
  },
  today: string,
): Job | null {
  const due = serviceDueOn({
    ...site,
    serviceStartedOn: site.serviceStartedOn ? isoDay(site.serviceStartedOn.getTime()) : null,
  });
  if (!due || due > today) return null;
  return {
    key: serviceKey(site.id, due),
    kind: "SERVICE",
    locationId: site.id,
    userId: site.userId,
    draft: serviceDraft(due),
  };
}

async function loadPayer(userId: string): Promise<Payer | null> {
  const u = await db().user.findUnique({
    where: { id: userId },
    select: { email: true, stripeCustomerId: true, paymentMethodId: true },
  });
  return u && { email: u.email, customerId: u.stripeCustomerId, paymentMethodId: u.paymentMethodId };
}

async function bill(job: Job, payer: Payer, today: string): Promise<Result> {
  const existing = await db().order.findUnique({
    where: { billingKey: job.key },
    select: { id: true, status: true, attempts: true, updatedAt: true, lastPaymentMethodId: true },
  });
  if (existing && existing.status !== "PENDING" && existing.status !== "PAYMENT_FAILED") return "skipped";
  // A charge is in flight; its webhook settles it.
  if (existing?.status === "PENDING" && existing.attempts > 0) return "waiting";
  if (
    existing?.status === "PAYMENT_FAILED" &&
    !shouldRetry({ ...existing, lastAttemptOn: isoDay(existing.updatedAt.getTime()) }, payer.paymentMethodId, today)
  ) {
    return "waiting";
  }

  const order = await saveDraft(job, payer, existing?.id);
  if (!order) return "skipped";
  if (!payer.customerId || !payer.paymentMethodId) {
    await db().order.update({
      where: { id: order.id },
      data: { status: "PAYMENT_FAILED", failureMessage: "Add a card to your account so we can send this." },
    });
    return "failed";
  }
  return charge(order, job, { customerId: payer.customerId, paymentMethodId: payer.paymentMethodId }, today);
}

/** Creates the order, or brings an unpaid one up to date with the subscriptions as they are now. */
async function saveDraft(job: Job, payer: Payer, existingId?: string): Promise<BillableOrder | null> {
  const totals = {
    subtotalCents: job.draft.subtotalCents,
    serviceCents: job.draft.serviceCents,
    shippingCents: 0,
    totalCents: job.draft.totalCents,
  };
  const lines = job.draft.lines.map((l) => ({
    variantId: l.variantId,
    subscriptionId: l.subscriptionId,
    sku: l.sku,
    name: l.name,
    quantity: l.quantity,
    unitCents: l.unitCents,
    mode: l.subscriptionId ? ("SUBSCRIBE" as const) : ("ONCE" as const),
    plan: l.plan ? PLAN_TO_DB[l.plan] : null,
    serviceCents: l.serviceCents,
    totalCents: l.totalCents,
  }));
  if (existingId) {
    return db().$transaction(async (tx) => {
      await tx.orderLine.deleteMany({ where: { orderId: existingId } });
      return tx.order.update({
        where: { id: existingId },
        data: { ...totals, lines: { create: lines } },
        select: orderSelect,
      });
    });
  }
  try {
    return await db().order.create({
      data: {
        ...totals,
        billingKey: job.key,
        kind: job.kind,
        userId: job.userId,
        locationId: job.locationId,
        email: payer.email,
        lines: { create: lines },
      },
      select: orderSelect,
    });
  } catch (err) {
    if ((err as { code?: string }).code === "P2002") return null; // another run made it first
    throw err;
  }
}

async function charge(
  order: BillableOrder,
  job: Job,
  payer: { customerId: string; paymentMethodId: string },
  today: string,
): Promise<Result> {
  const attempt = order.attempts + 1;
  const claimed = await db().order.updateMany({
    where: { id: order.id, attempts: order.attempts, status: { in: ["PENDING", "PAYMENT_FAILED"] } },
    data: { attempts: attempt, status: "PENDING", lastPaymentMethodId: payer.paymentMethodId, failureMessage: null },
  });
  if (claimed.count === 0) return "skipped";

  let intent: Stripe.PaymentIntent;
  try {
    intent = await stripe().paymentIntents.create(
      {
        amount: order.totalCents,
        currency: "usd",
        customer: payer.customerId,
        payment_method: payer.paymentMethodId,
        off_session: true,
        confirm: true,
        description: `PureFlow order ${order.number}`,
        metadata: { orderId: order.id, kind: job.kind.toLowerCase() },
      },
      { idempotencyKey: `bill:${order.id}:${attempt}` },
    );
  } catch (err) {
    // Declines and bad payment methods are final for this attempt. Anything
    // else (network, Stripe outage) has an unknown outcome: leave the order
    // in flight for the webhook rather than risk charging twice.
    if (err instanceof Stripe.errors.StripeCardError || err instanceof Stripe.errors.StripeInvalidRequestError) {
      const piId = err.payment_intent?.id ?? null;
      if (piId) await db().order.update({ where: { id: order.id }, data: { stripePaymentIntentId: piId } });
      const message = declineMessage({
        type: err instanceof Stripe.errors.StripeCardError ? "card_error" : "invalid_request_error",
        code: err.code,
        message: err.message,
      });
      await db().$transaction((tx) => markBillingFailed(tx, order.id, piId, message));
      return "failed";
    }
    console.error(`[billing] charge for order ${order.id} has an unknown outcome`, err);
    return "waiting";
  }

  await db().order.update({ where: { id: order.id }, data: { stripePaymentIntentId: intent.id } });
  if (intent.status === "succeeded") {
    await db().$transaction((tx) => markBillingPaid(tx, order.id, intent.id, today));
    return "paid";
  }
  if (intent.status === "processing") return "waiting";
  await db().$transaction((tx) =>
    markBillingFailed(tx, order.id, intent.id, declineMessage(intent.last_payment_error)),
  );
  return "failed";
}

/** Charges still in flight after a day are flagged for someone to check in Stripe. */
async function flagStuckAttempts() {
  const r = await db().order.updateMany({
    where: {
      kind: { in: ["RENEWAL", "SERVICE"] },
      status: "PENDING",
      attempts: { gt: 0 },
      needsReview: false,
      updatedAt: { lt: new Date(Date.now() - 86_400_000) },
    },
    data: { needsReview: true },
  });
  return r.count;
}
