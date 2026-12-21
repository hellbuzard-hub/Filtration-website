import "server-only";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { stripe } from "@/lib/stripe";
import { PLAN_FROM_DB, PLAN_TO_DB, toDbDate } from "@/lib/data/subscriptions";
import { declineMessage } from "@/lib/payments/decline";
import { dropCancelledRenewals, markBillingFailed, markBillingPaid } from "@/lib/payments/orders";
import { billingPayment } from "@/lib/payments/webhooks";
import { paymentReadiness, sandboxBillingBlock } from "@/lib/payments/readiness";
import { defaultShipOn, isoDay } from "@/lib/subscriptions/schedule";
import {
  dueShipments,
  lateBooking,
  previousAttempt,
  renewalDraft,
  renewalKey,
  serviceDraft,
  serviceDueOn,
  serviceKey,
  shouldRetry,
  type DueItem,
  type Draft,
} from "./rules";
import { logError } from "@/lib/log";

// The billing run: charges the card on file for every subscription shipment
// that has come due, and for each month of Industrial service. A scheduler
// calls it once a day (POST /api/billing/run, or `npm run billing:run`).
//
// Safe to run more than once: each shipment or service month has one order
// (unique billingKey in each Stripe mode), each charge attempt is claimed with
// a compare-and-set on the attempt count, Stripe sees one idempotency key per
// attempt, and before a retry the last attempt's payment is checked so a late
// success is recorded instead of charging again.
//
// It charges nothing unless payments are ready (both Stripe secrets set and
// the key accepted), and only bills subscriptions, service contracts and
// cards from the Stripe mode the site is in.

export type BillingSummary = {
  paid: number;
  /** Paid, but the payment didn't match the order: held for a person to check. */
  held: number;
  failed: number;
  waiting: number;
  skipped: number;
  flagged: number;
};
type Result = Exclude<keyof BillingSummary, "flagged">;

type Payer = { email: string; customerId: string | null; paymentMethodId: string | null };
type Job = { key: string; kind: "RENEWAL" | "SERVICE"; locationId: string; userId: string; draft: Draft };
/** The day being billed and the Stripe mode charges are made in. */
type Run = { today: string; livemode: boolean };

const orderSelect = { id: true, number: true, attempts: true, totalCents: true } as const;
type BillableOrder = { id: string; number: number; attempts: number; totalCents: number };

export class PaymentsNotReady extends Error {
  override name = "PaymentsNotReady";
}

export type BillingReadiness = { ok: true; livemode: boolean } | { ok: false; reason: string };

/**
 * The Stripe mode billing can run in now, or why it can't: payments must be
 * ready, and sandbox (test-mode) charges never run against production data.
 */
export async function billingReadiness(): Promise<BillingReadiness> {
  const payments = await paymentReadiness();
  if (!payments.ready) return { ok: false, reason: payments.reason };
  if (!payments.livemode) {
    const block = await sandboxBillingBlock();
    if (block) return { ok: false, reason: block };
  }
  return { ok: true, livemode: payments.livemode };
}

async function readyRun(today: string): Promise<Run> {
  const billing = await billingReadiness();
  if (!billing.ok) throw new PaymentsNotReady(`billing can't run (${billing.reason})`);
  return { today, livemode: billing.livemode };
}

export async function runBilling(today: string): Promise<BillingSummary> {
  const ctx = await readyRun(today);
  const summary: BillingSummary = {
    paid: 0,
    held: 0,
    failed: 0,
    waiting: 0,
    skipped: 0,
    flagged: await flagStuckAttempts(),
  };
  await dropCancelledRenewals(db(), { livemode: ctx.livemode });
  await moveLateBookings(ctx);
  const payers = new Map<string, Payer | null>();
  const payer = async (userId: string) => {
    if (!payers.has(userId)) payers.set(userId, await loadPayer(userId, ctx.livemode));
    return payers.get(userId) ?? null;
  };
  const run = async (job: Job) => {
    const p = await payer(job.userId);
    const result: Result = p ? await bill(job, p, ctx) : "skipped";
    summary[result]++;
  };

  // Subscription shipments due today or earlier, started in this Stripe mode.
  const subs = await db().subscription.findMany({
    where: {
      status: "ACTIVE",
      livemode: ctx.livemode,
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

  // Industrial service months, for contracts started in this Stripe mode.
  const sites = await db().location.findMany({
    where: { industrialService: true, serviceStartedOn: { not: null }, serviceLivemode: ctx.livemode },
    select: siteSelect,
  });
  for (const site of sites) {
    const job = serviceJob(site, today);
    if (job) await run(job);
  }
  return summary;
}

/**
 * A location has one order a day, so a filter booked for a day that was already
 * charged ("Book a visit now", after the morning's run) can't get on that order
 * and would never be billed or sent. The next day's run moves it to that day,
 * where it shares the visit with whatever else is due.
 */
async function moveLateBookings({ today, livemode }: Run) {
  const late = await db().subscription.findMany({
    where: { status: "ACTIVE", livemode, nextShipOn: { lt: toDbDate(today) } },
    select: { id: true, locationId: true, installedOn: true, intervalDays: true, nextShipOn: true },
  });
  const keyOf = (s: (typeof late)[number]) => renewalKey(s.locationId, isoDay(s.nextShipOn!.getTime()));
  const closed = await db().order.findMany({
    where: { livemode, billingKey: { in: late.map(keyOf) }, status: { in: ["PAID", "REFUNDED", "CANCELLED"] } },
    select: { billingKey: true, status: true, needsReview: true, lines: { select: { subscriptionId: true } } },
  });
  const orders = new Map(closed.map((o) => [o.billingKey, o]));
  for (const s of late) {
    const order = orders.get(keyOf(s));
    const move = order ? lateBooking(order, s.id) : "held";
    if (move === "held") continue;
    const installedOn = isoDay(s.installedOn.getTime());
    const nextShipOn = move === "today" ? today : defaultShipOn({ installedOn, intervalDays: s.intervalDays }, today);
    // Only while it's still due that day: a date just set by a payment, another
    // run or the customer stays as it is, so nothing is charged twice.
    await db().subscription.updateMany({
      where: { id: s.id, status: "ACTIVE", nextShipOn: s.nextShipOn },
      data: { nextShipOn: toDbDate(nextShipOn) },
    });
  }
}

/**
 * Charges the first month as soon as Industrial service starts, rather than at
 * the next run. Skipped while payments aren't ready; the daily run charges it later.
 */
export async function billServiceNow(locationId: string, today: string): Promise<Result> {
  const billing = await billingReadiness();
  if (!billing.ok) return "skipped";
  const ctx = { today, livemode: billing.livemode };
  const site = await db().location.findUnique({ where: { id: locationId }, select: siteSelect });
  const job = site && site.serviceLivemode === ctx.livemode && serviceJob(site, today);
  if (!job) return "skipped";
  const payer = await loadPayer(job.userId, ctx.livemode);
  return payer ? bill(job, payer, ctx) : "skipped";
}

const siteSelect = {
  id: true,
  userId: true,
  industrialService: true,
  serviceStartedOn: true,
  servicePaidMonths: true,
  serviceLivemode: true,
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

/** The customer and card to charge. A Stripe customer or card from the other mode counts as none. */
async function loadPayer(userId: string, livemode: boolean): Promise<Payer | null> {
  const u = await db().user.findUnique({
    where: { id: userId },
    select: { email: true, stripeCustomerId: true, paymentMethodId: true, stripeLivemode: true },
  });
  if (!u) return null;
  const sameMode = u.stripeLivemode === livemode;
  return {
    email: u.email,
    customerId: sameMode ? u.stripeCustomerId : null,
    paymentMethodId: sameMode ? u.paymentMethodId : null,
  };
}

async function bill(job: Job, payer: Payer, ctx: Run): Promise<Result> {
  const existing = await db().order.findUnique({
    where: { livemode_billingKey: { livemode: ctx.livemode, billingKey: job.key } },
    select: {
      id: true,
      status: true,
      attempts: true,
      updatedAt: true,
      lastPaymentMethodId: true,
      stripePaymentIntentId: true,
    },
  });
  if (existing && existing.status !== "PENDING" && existing.status !== "PAYMENT_FAILED") return "skipped";
  // A charge is in flight; its webhook settles it.
  if (existing?.status === "PENDING" && existing.attempts > 0) return "waiting";
  if (
    existing?.status === "PAYMENT_FAILED" &&
    !shouldRetry({ ...existing, lastAttemptOn: isoDay(existing.updatedAt.getTime()) }, payer.paymentMethodId, ctx.today)
  ) {
    return "waiting";
  }
  if (existing?.status === "PAYMENT_FAILED" && existing.stripePaymentIntentId) {
    const last = await settleLastAttempt(existing.id, existing.stripePaymentIntentId, ctx);
    if (last !== "retry") return last;
  }

  const order = await saveDraft(job, payer, ctx, existing ?? undefined);
  if (!order) return "skipped";
  if (!payer.customerId || !payer.paymentMethodId) {
    await db().order.update({
      where: { id: order.id },
      data: { status: "PAYMENT_FAILED", failureMessage: "Add a card to your account so we can send this." },
    });
    return "failed";
  }
  return charge(order, job, { customerId: payer.customerId, paymentMethodId: payer.paymentMethodId }, ctx);
}

/**
 * Checks the last attempt's payment before trying again: a success whose
 * webhook was missed or is late is recorded instead of charging twice, and a
 * payment that could still complete is cancelled first.
 */
async function settleLastAttempt(orderId: string, paymentIntentId: string, ctx: Run): Promise<"retry" | Result> {
  try {
    const intent = await stripe().paymentIntents.retrieve(paymentIntentId);
    switch (previousAttempt(intent.status)) {
      case "paid": {
        const outcome = await db().$transaction((tx) => markBillingPaid(tx, orderId, billingPayment(intent), ctx));
        return outcome === "held" ? "held" : "paid";
      }
      case "waiting":
        return "waiting";
      case "cancel":
        await stripe().paymentIntents.cancel(intent.id, {}, { idempotencyKey: `cancel:${intent.id}` });
        return "retry";
      case "retry":
        return "retry";
    }
  } catch (err) {
    // Unknown state: leave it for the next run rather than risk a second charge.
    logError(`[billing] couldn't check the last charge for order ${orderId}`, err);
    return "waiting";
  }
}

/** Creates the order, or brings an unpaid one up to date with the subscriptions as they are now. */
async function saveDraft(
  job: Job,
  payer: Payer,
  ctx: Run,
  existing?: { id: string; attempts: number },
): Promise<BillableOrder | null> {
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
  if (existing) {
    return db().$transaction(async (tx) => {
      // Only while it's still unpaid with no new attempt, and the order row is
      // changed before its lines, as a cancellation does.
      const kept = await tx.order.updateMany({
        where: { id: existing.id, status: { in: ["PENDING", "PAYMENT_FAILED"] }, attempts: existing.attempts },
        data: totals,
      });
      if (!kept.count) return null;
      await tx.orderLine.deleteMany({ where: { orderId: existing.id } });
      await tx.orderLine.createMany({ data: lines.map((l) => ({ ...l, orderId: existing.id })) });
      return tx.order.findUniqueOrThrow({ where: { id: existing.id }, select: orderSelect });
    });
  }
  try {
    return await db().order.create({
      data: {
        ...totals,
        billingKey: job.key,
        livemode: ctx.livemode,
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
  ctx: Run,
): Promise<Result> {
  const attempt = order.attempts + 1;
  // The last attempt's payment id is cleared, so a late event about it can't settle this one.
  const claimed = await db().order.updateMany({
    where: {
      id: order.id,
      livemode: ctx.livemode,
      attempts: order.attempts,
      status: { in: ["PENDING", "PAYMENT_FAILED"] },
      // Exactly what was drafted: not repriced since, and no filter in it
      // cancelled or paused since. The next run drafts it again.
      totalCents: order.totalCents,
      lines: { none: { subscription: { status: { not: "ACTIVE" } } } },
    },
    data: {
      attempts: attempt,
      status: "PENDING",
      lastPaymentMethodId: payer.paymentMethodId,
      stripePaymentIntentId: null,
      failureMessage: null,
    },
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
        description: `Filtronix order ${order.number}`,
        // The attempt number lets a webhook that beats the save below prove it's this attempt's payment.
        metadata: { orderId: order.id, kind: job.kind.toLowerCase(), attempt: String(attempt) },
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
      await db().$transaction((tx) => markBillingFailed(tx, order.id, piId, message, ctx.livemode));
      return "failed";
    }
    logError(`[billing] charge for order ${order.id} has an unknown outcome`, err);
    return "waiting";
  }

  await db().order.update({ where: { id: order.id }, data: { stripePaymentIntentId: intent.id } });
  if (intent.status === "succeeded") {
    const outcome = await db().$transaction((tx) =>
      markBillingPaid(tx, order.id, { ...billingPayment(intent), attempt }, ctx),
    );
    return outcome === "held" ? "held" : "paid";
  }
  if (intent.status === "processing") return "waiting";
  await db().$transaction((tx) =>
    markBillingFailed(tx, order.id, intent.id, declineMessage(intent.last_payment_error), ctx.livemode),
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
    data: { needsReview: true, reviewReason: "charge_unknown" },
  });
  return r.count;
}
