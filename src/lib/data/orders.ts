import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { OrderLineView } from "@/components/orders/order-details";

export const orderViewSelect = {
  id: true,
  number: true,
  kind: true,
  status: true,
  userId: true,
  email: true,
  subtotalCents: true,
  shippingCents: true,
  serviceCents: true,
  totalCents: true,
  shipTo: true,
  failureMessage: true,
  needsReview: true,
  stripeCheckoutSessionId: true,
  createdAt: true,
  paidAt: true,
  location: { select: { name: true, line1: true, line2: true, city: true, region: true, postalCode: true } },
  lines: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      name: true,
      quantity: true,
      unitCents: true,
      serviceCents: true,
      totalCents: true,
      mode: true,
      subscription: { select: { nextShipOn: true } },
    },
  },
} satisfies Prisma.OrderSelect;

export type OrderView = Prisma.OrderGetPayload<{ select: typeof orderViewSelect }>;

export const loadOrder = (id: string) => db().order.findUnique({ where: { id }, select: orderViewSelect });

export const lineViews = (o: OrderView): OrderLineView[] =>
  o.lines.map((l) => ({
    id: l.id,
    name: l.name,
    quantity: l.quantity,
    unitCents: l.unitCents,
    serviceCents: l.serviceCents,
    totalCents: l.totalCents,
    subscribed: l.mode === "SUBSCRIBE",
  }));

/** One line for where an order ships: a saved address, or what was entered on Stripe. */
export function shipsTo(o: OrderView): string | null {
  if (o.location) {
    const l = o.location;
    return `${l.name}, ${l.line1}${l.line2 ? `, ${l.line2}` : ""}, ${l.city}, ${l.region} ${l.postalCode}`;
  }
  const s = o.shipTo as Record<string, string | null> | null;
  if (!s?.line1) return null;
  return [s.name, s.line1, s.line2, s.city, [s.state, s.postalCode].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ");
}

export const KIND_LABEL = {
  CHECKOUT: "Order",
  RENEWAL: "Subscription shipment",
  SERVICE: "Industrial service",
} as const;
export const STATUS_LABEL = {
  PENDING: "Waiting for payment",
  PAID: "Paid",
  PAYMENT_FAILED: "Payment failed",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
} as const;
