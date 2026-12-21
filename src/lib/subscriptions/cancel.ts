import "server-only";
import { db } from "@/lib/db";
import { withoutSubscription } from "@/lib/billing/rules";
import { PLAN_FROM_DB } from "@/lib/data/subscriptions";

export type CancelOutcome =
  { ok: true; label: string } | { ok: false; reason: "not_found" | "not_this_filter" | "already_cancelled" };

class AlreadyCancelled extends Error {}

/**
 * Cancels one of a customer's filters for good. The filter is found by id
 * among the customer's own locations, and has to carry the label the customer
 * confirmed, so a stale or forged id can't cancel a different filter.
 *
 * Shipments not charged yet (never tried, or declined and waiting to retry)
 * drop the filter: a shipment of only this filter is cancelled, and one with
 * other filters is repriced without it. A charge already in flight, paid
 * orders, other filters and the site's Industrial service contract are left
 * as they are.
 *
 * Orders are changed before the filter, the same order a payment webhook
 * locks them in, and each change is conditional on the order still being
 * unpaid with no new attempt started. A charge that claims the order first
 * goes ahead; one that comes after sees a different total or a cancelled
 * order and doesn't charge.
 */
export async function cancelFilter(userId: string, id: string, label: string): Promise<CancelOutcome> {
  try {
    return await db().$transaction(async (tx) => {
      const sub = await tx.subscription.findFirst({
        where: { id, location: { userId } },
        select: { label: true, status: true },
      });
      if (!sub) return { ok: false, reason: "not_found" } as const;
      if (sub.status === "CANCELLED") return { ok: false, reason: "already_cancelled" } as const;
      if (sub.label !== label) return { ok: false, reason: "not_this_filter" } as const;

      const unpaid = await tx.order.findMany({
        where: {
          kind: "RENEWAL",
          OR: [{ status: "PAYMENT_FAILED" }, { status: "PENDING", attempts: 0 }],
          lines: { some: { subscriptionId: id } },
        },
        select: {
          id: true,
          status: true,
          attempts: true,
          shippingCents: true,
          lines: { select: { subscriptionId: true, unitCents: true, quantity: true, plan: true, serviceCents: true } },
        },
      });
      for (const order of unpaid) {
        const where = { id: order.id, status: order.status, attempts: order.attempts };
        const lines = order.lines.map((l) => ({ ...l, plan: l.plan && PLAN_FROM_DB[l.plan] }));
        const left = withoutSubscription(lines, id, order.shippingCents);
        if (!left) {
          await tx.order.updateMany({ where, data: { status: "CANCELLED" } });
          continue;
        }
        const { subtotalCents, serviceCents, totalCents } = left;
        const repriced = await tx.order.updateMany({ where, data: { subtotalCents, serviceCents, totalCents } });
        if (!repriced.count) continue;
        await tx.orderLine.deleteMany({ where: { orderId: order.id, subscriptionId: id } });
        // The visit's fees may have been on that line: save the ones that moved to the lines left.
        const saved = new Map(order.lines.map((l) => [l.subscriptionId, l.serviceCents]));
        for (const l of left.lines) {
          if (l.serviceCents === saved.get(l.subscriptionId)) continue;
          await tx.orderLine.updateMany({
            where: { orderId: order.id, subscriptionId: l.subscriptionId },
            data: { serviceCents: l.serviceCents, totalCents: l.totalCents },
          });
        }
      }

      // Terminal: nothing reactivates a cancelled filter, and it has no next shipment.
      const cancelled = await tx.subscription.updateMany({
        where: { id, status: { in: ["ACTIVE", "PAUSED"] } },
        data: { status: "CANCELLED", nextShipOn: null },
      });
      // Cancelled at the same moment from another tab: undo the order changes above.
      if (cancelled.count === 0) throw new AlreadyCancelled();
      return { ok: true, label: sub.label } as const;
    });
  } catch (err) {
    if (err instanceof AlreadyCancelled) return { ok: false, reason: "already_cancelled" };
    throw err;
  }
}
