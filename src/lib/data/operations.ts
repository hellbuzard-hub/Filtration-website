import "server-only";
import { db } from "@/lib/db";
import { formatAddress, PLAN_FROM_DB, toDbDate } from "@/lib/data/subscriptions";
import {
  buildSchedule,
  chargeState,
  stopKey,
  type ChargeState,
  type DueFilter,
  type Schedule,
  type StopPlace,
} from "@/lib/operations/schedule";
import { paymentLivemode } from "@/lib/payments/readiness";
import { addDays, isoDay } from "@/lib/subscriptions/schedule";

/** Days ahead the staff schedule looks. */
export const SCHEDULE_HORIZON_DAYS = 14;

/**
 * Active filters due by today + SCHEDULE_HORIZON_DAYS, overdue ones included,
 * grouped into stops. Only filters the billing run would charge: started in the
 * site's Stripe mode, and still in the catalog. Reads only.
 */
export async function loadStaffSchedule(today: string): Promise<Schedule & { livemode: boolean }> {
  const livemode = paymentLivemode();
  const through = addDays(today, SCHEDULE_HORIZON_DAYS);
  const subs = await db().subscription.findMany({
    where: {
      status: "ACTIVE",
      livemode,
      nextShipOn: { lte: toDbDate(through) },
      variant: { active: true, product: { active: true } },
    },
    orderBy: { nextShipOn: "asc" },
    take: 2000,
    select: {
      id: true,
      locationId: true,
      label: true,
      quantity: true,
      plan: true,
      nextShipOn: true,
      variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
      location: {
        select: {
          name: true,
          kind: true,
          line1: true,
          line2: true,
          city: true,
          region: true,
          postalCode: true,
          user: { select: { name: true, email: true } },
        },
      },
    },
  });

  const filters: DueFilter[] = [];
  const places = new Map<string, StopPlace>();
  for (const s of subs) {
    filters.push({
      subscriptionId: s.id,
      locationId: s.locationId,
      dueOn: isoDay(s.nextShipOn!.getTime()),
      plan: PLAN_FROM_DB[s.plan],
      label: s.label,
      product: `${s.variant.product.name}, ${s.variant.name}`,
      sku: s.variant.sku,
      quantity: s.quantity,
    });
    const l = s.location;
    places.set(s.locationId, {
      name: l.name,
      kind: l.kind === "BUSINESS" ? "business" : "home",
      address: formatAddress(l),
      postalCode: l.postalCode,
      customer: l.user.name ? `${l.user.name} (${l.user.email})` : l.user.email,
    });
  }

  const keys = [...new Set(filters.map((f) => stopKey(f.locationId, f.dueOn)))];
  const orders = keys.length
    ? await db().order.findMany({
        where: { livemode, kind: "RENEWAL", billingKey: { in: keys } },
        select: { billingKey: true, status: true, needsReview: true },
      })
    : [];
  const charges = new Map<string, ChargeState>(orders.map((o) => [o.billingKey!, chargeState(o)]));

  return {
    ...buildSchedule({ filters, places, charges, today, horizonDays: SCHEDULE_HORIZON_DAYS }),
    livemode,
  };
}
