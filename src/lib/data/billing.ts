import "server-only";
import { db } from "@/lib/db";
import { cardSelect, cardSummary } from "@/lib/payments/card";
import { paymentLivemode } from "@/lib/payments/readiness";
import type { CardSummary } from "@/lib/payments/card-label";

export type FailedCharge = { id: string; number: number; totalCents: number; message: string; place: string | null };
export type BillingStatus = { card: CardSummary | null; failed: FailedCharge[] };

/**
 * The card on file and any shipment or service charge waiting on the
 * customer, in the Stripe mode the site is in.
 */
export async function loadBillingStatus(userId: string): Promise<BillingStatus> {
  const livemode = paymentLivemode();
  const [user, failed] = await Promise.all([
    db().user.findUnique({ where: { id: userId }, select: cardSelect }),
    db().order.findMany({
      where: { userId, livemode, kind: { in: ["RENEWAL", "SERVICE"] }, status: "PAYMENT_FAILED" },
      orderBy: { createdAt: "asc" },
      take: 10,
      select: { id: true, number: true, totalCents: true, failureMessage: true, location: { select: { name: true } } },
    }),
  ]);
  return {
    card: user ? cardSummary(user, livemode) : null,
    failed: failed.map((o) => ({
      id: o.id,
      number: o.number,
      totalCents: o.totalCents,
      message: o.failureMessage ?? "We couldn't charge your card.",
      place: o.location?.name ?? null,
    })),
  };
}
