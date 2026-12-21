// Pure billing rules for subscription shipments and Industrial service. No I/O:
// the billing run (src/lib/billing/run.ts) loads rows, asks these functions
// what to charge, and records the result. Unit tested in tests/unit.

import { deliveryCharge, INDUSTRIAL_SERVICE, visitFees, type PlanId } from "@/lib/subscriptions/plans";
import { addDays, addMonths } from "@/lib/subscriptions/schedule";

/** A subscription whose shipment date has come. */
export type DueItem = {
  subscriptionId: string;
  locationId: string;
  variantId: string;
  sku: string;
  name: string;
  /** yyyy-mm-dd */
  nextShipOn: string;
  plan: PlanId;
  quantity: number;
  /** Catalog price for one unit, before the plan discount. */
  listCents: number;
};

/** One shipment: every filter at a location due on the same day. */
export type DueShipment = { key: string; locationId: string; shipOn: string; items: DueItem[] };

/** Groups due subscriptions into shipments, the same way the hub lists them. */
export function dueShipments(items: DueItem[], today: string): DueShipment[] {
  const groups = new Map<string, DueShipment>();
  for (const it of items) {
    if (it.nextShipOn > today) continue;
    const key = renewalKey(it.locationId, it.nextShipOn);
    const g = groups.get(key) ?? { key, locationId: it.locationId, shipOn: it.nextShipOn, items: [] };
    g.items.push(it);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => a.shipOn.localeCompare(b.shipOn) || a.key.localeCompare(b.key));
}

/** One order per location and ship date, so running billing twice can't charge twice. */
export const renewalKey = (locationId: string, shipOn: string) => `renewal:${locationId}:${shipOn}`;
export const serviceKey = (locationId: string, periodStart: string) => `service:${locationId}:${periodStart}`;
/** The period start a service order's key was made for. */
export const periodFromServiceKey = (key: string) => key.split(":")[2] ?? "";

/** A renewal order that's done with: paid, refunded or cancelled. */
export type ClosedOrder = { status: string; needsReview: boolean; lines: { subscriptionId: string | null }[] };

/**
 * What to do with a filter still due on an earlier day whose order is closed.
 * It was booked for that day after the day was charged, and there's one order
 * per day, so it goes out today instead. A filter that order paid for isn't
 * charged twice for the same day: it goes back to its regular schedule. One
 * whose payment is held for review waits for a person.
 */
export function lateBooking(order: ClosedOrder, subscriptionId: string): "today" | "regular" | "held" {
  if (!order.lines.some((l) => l.subscriptionId === subscriptionId)) return "today";
  if (order.needsReview) return "held";
  return order.status === "PAID" ? "regular" : "today";
}

export type DraftLine = {
  variantId: string | null;
  subscriptionId: string | null;
  sku: string;
  name: string;
  quantity: number;
  /** After the plan discount. */
  unitCents: number;
  plan: PlanId | null;
  serviceCents: number;
  totalCents: number;
};

export type Draft = { lines: DraftLine[]; subtotalCents: number; serviceCents: number; totalCents: number };

const draft = (lines: DraftLine[]): Draft => {
  const subtotalCents = lines.reduce((n, l) => n + l.unitCents * l.quantity, 0);
  const serviceCents = lines.reduce((n, l) => n + l.serviceCents, 0);
  return { lines, subtotalCents, serviceCents, totalCents: subtotalCents + serviceCents };
};

/** What a shipment costs: each filter at its plan's price, plus one visit's fees. Shipping is free. */
export function renewalDraft(shipment: DueShipment): Draft {
  const fees = visitFees(shipment.items);
  return draft(
    shipment.items.map((it, i) => {
      const { filtersCents } = deliveryCharge(it.listCents, it.quantity, it.plan);
      return {
        variantId: it.variantId,
        subscriptionId: it.subscriptionId,
        sku: it.sku,
        name: it.name,
        quantity: it.quantity,
        unitCents: filtersCents / it.quantity,
        plan: it.plan,
        serviceCents: fees[i],
        totalCents: filtersCents + fees[i],
      };
    }),
  );
}

type PricedLine = { subscriptionId: string | null; unitCents: number; quantity: number; plan: PlanId | null };

/**
 * An unpaid shipment with one cancelled filter taken out: the lines left and
 * their totals. The visit's fees are worked out again, as renewalDraft does,
 * because the line that went may be the one that carried them. Null when
 * nothing is left to send.
 */
export function withoutSubscription<L extends PricedLine>(lines: L[], subscriptionId: string, shippingCents = 0) {
  const left = lines.filter((l) => l.subscriptionId !== subscriptionId);
  if (left.length === 0) return null;
  const fees = visitFees(left);
  const kept = left.map((l, i) => ({
    ...l,
    serviceCents: fees[i],
    totalCents: l.unitCents * l.quantity + fees[i],
  }));
  const subtotalCents = kept.reduce((n, l) => n + l.unitCents * l.quantity, 0);
  const serviceCents = kept.reduce((n, l) => n + l.serviceCents, 0);
  return { lines: kept, subtotalCents, serviceCents, totalCents: subtotalCents + serviceCents + shippingCents };
}

export const SERVICE_SKU = "SERVICE-INDUSTRIAL";

const monthDay = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
const day = (iso: string) => monthDay.format(new Date(`${iso}T00:00:00Z`));

/** One month of Industrial service starting on `periodStart`. */
export function serviceDraft(periodStart: string): Draft {
  const periodEnd = addDays(addMonths(periodStart, 1), -1);
  return draft([
    {
      variantId: null,
      subscriptionId: null,
      sku: SERVICE_SKU,
      name: `Industrial service, ${day(periodStart)} to ${day(periodEnd)}`,
      quantity: 1,
      unitCents: 0,
      plan: "industrial",
      serviceCents: INDUSTRIAL_SERVICE.monthlyCents,
      totalCents: INDUSTRIAL_SERVICE.monthlyCents,
    },
  ]);
}

/** When the next month of Industrial service is charged, or null while it's off. */
export function serviceDueOn(loc: {
  industrialService: boolean;
  serviceStartedOn: string | null;
  servicePaidMonths: number;
}) {
  if (!loc.industrialService || !loc.serviceStartedOn) return null;
  return addMonths(loc.serviceStartedOn, loc.servicePaidMonths);
}

/** Tries per order before we stop and wait for the customer to update their card. */
export const MAX_ATTEMPTS = 4;

/**
 * Whether a failed charge is tried again on this run: at once with a new card,
 * otherwise once a day up to MAX_ATTEMPTS.
 */
export function shouldRetry(
  order: { attempts: number; lastAttemptOn: string; lastPaymentMethodId: string | null },
  paymentMethodId: string | null,
  today: string,
) {
  if (!paymentMethodId) return false;
  if (paymentMethodId !== order.lastPaymentMethodId) return true;
  return order.attempts < MAX_ATTEMPTS && order.lastAttemptOn < today;
}

/**
 * Before a failed charge is tried again, what the last attempt's payment
 * shows. A success whose webhook was missed or is late is recorded instead of
 * charging again; one still settling is waited for; one that could still be
 * completed is cancelled first, so it can't succeed after the new attempt does.
 */
export function previousAttempt(status: string | null): "retry" | "paid" | "waiting" | "cancel" {
  switch (status) {
    case null:
    case "canceled":
      return "retry";
    case "succeeded":
      return "paid";
    case "requires_payment_method":
    case "requires_confirmation":
    case "requires_action":
      return "cancel";
    default:
      // processing, requires_capture, or a status we don't know: don't charge again.
      return "waiting";
  }
}
