import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { OrderDetails } from "@/components/orders/order-details";
import { requireUser } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { KIND_LABEL, lineViews, orderViewSelect, shipsTo, STATUS_LABEL } from "@/lib/data/orders";
import { formatCents } from "@/lib/money";

export const metadata: Metadata = { title: "Orders", robots: { index: false } };

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" });

export default function OrdersPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold font-plate">Orders</h1>
        <Link href="/account" className="btn text-sm btn-outline">
          Account
        </Link>
      </div>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-panel bg-media-deep" />}>
        <Orders />
      </Suspense>
    </div>
  );
}

async function Orders() {
  const session = await requireUser("/account/orders");
  // Abandoned checkouts aren't orders to the customer, so they're left out.
  const orders = await db().order.findMany({
    where: { userId: session.user.id, NOT: { kind: "CHECKOUT", status: { in: ["PENDING", "CANCELLED"] } } },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: orderViewSelect,
  });

  if (orders.length === 0) {
    return (
      <p className="mt-8 rounded-panel border border-line bg-white p-6 text-housing-500">
        No orders yet. Subscription shipments and Industrial service charges will show here too.
      </p>
    );
  }

  return (
    <ul className="mt-8 space-y-4" data-testid="orders">
      {orders.map((o) => {
        const address = shipsTo(o);
        const failed = o.status === "PAYMENT_FAILED";
        const held = o.status === "PAID" && o.needsReview;
        return (
          <li key={o.id} className={`rounded-panel border bg-white p-5 ${failed ? "border-alert/50" : "border-line"}`}>
            <details>
              <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span>
                  <span className="font-semibold">
                    {KIND_LABEL[o.kind]} {o.number}
                  </span>{" "}
                  <span className="text-sm text-housing-500">{dateFmt.format(o.paidAt ?? o.createdAt)}</span>
                </span>
                <span className="flex items-baseline gap-3 text-sm">
                  <span className={failed ? "font-semibold text-alert" : "text-housing-500"}>
                    {held ? "Paid, being checked" : STATUS_LABEL[o.status]}
                  </span>
                  <span className="font-semibold tabular-nums">{formatCents(o.totalCents)}</span>
                </span>
              </summary>
              {failed && o.failureMessage && <p className="mt-2 text-sm text-alert">{o.failureMessage}</p>}
              {held && (
                <p className="mt-2 text-sm text-housing-700" data-testid="order-held">
                  We received your payment and are checking this order before it ships. Nothing in it starts or ships
                  until then.
                </p>
              )}
              {address && <p className="mt-3 text-sm text-housing-500">Ships to {address}</p>}
              <div className="mt-2">
                <OrderDetails lines={lineViews(o)} totals={o} />
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
