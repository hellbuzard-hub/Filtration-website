import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CircleCheck, Clock } from "lucide-react";
import { currentSession } from "@/lib/auth-guards";
import { ClearCart } from "@/components/checkout/clear-cart";
import { OrderDetails } from "@/components/orders/order-details";
import { lineViews, loadOrder, shipsTo } from "@/lib/data/orders";
import { syncCheckoutSession } from "@/lib/payments/webhooks";
import { paymentConfig } from "@/lib/payments/readiness";
import { idSchema } from "@/lib/validation";
import { logError } from "@/lib/log";

export const metadata: Metadata = { title: "Order received", robots: { index: false } };

const dateFmt = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

export default function CheckoutSuccessPage({ searchParams }: PageProps<"/checkout/success">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-panel bg-media-deep" />}>
        <Result searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Result({ searchParams }: Pick<PageProps<"/checkout/success">, "searchParams">) {
  const [params, session] = await Promise.all([searchParams, currentSession()]);
  const orderId = idSchema.safeParse(one(params.order));
  const rawSession = one(params.session_id);
  const sessionId = rawSession && /^cs_[A-Za-z0-9_]{6,200}$/.test(rawSession) ? rawSession : null;
  if (!orderId.success) notFound();

  let order = await loadOrder(orderId.data);
  // Only the buyer sees an order: the signed-in owner, or whoever holds the
  // Checkout session id, which only Stripe's redirect carries.
  const allowed =
    order &&
    order.kind === "CHECKOUT" &&
    ((sessionId && order.stripeCheckoutSessionId === sessionId) ||
      (order.userId && order.userId === session?.user?.id));
  if (!order || !allowed) notFound();

  if (order.status === "PENDING" && sessionId && paymentConfig().ready) {
    try {
      await syncCheckoutSession(sessionId);
      order = (await loadOrder(order.id)) ?? order;
    } catch (err) {
      logError("[checkout] couldn't check the session", err);
    }
  }

  if (order.status === "CANCELLED") {
    return (
      <div className="rounded-panel border border-line bg-white p-6">
        <h1 className="text-2xl font-bold font-plate">This checkout didn&apos;t go through</h1>
        <p className="mt-2 text-housing-500">Nothing was charged. Your cart is still saved on this device.</p>
        <Link href="/checkout" className="mt-5 btn btn-primary">
          Back to checkout
        </Link>
      </div>
    );
  }

  const paid = order.status === "PAID" || order.status === "REFUNDED";
  // Paid, but something didn't match: a person checks it before anything ships or starts.
  const held = order.status === "PAID" && order.needsReview;
  const nextShip = order.lines
    .map((l) => l.subscription?.nextShipOn)
    .filter((d): d is Date => !!d)
    .sort((a, b) => a.getTime() - b.getTime())[0];
  const address = shipsTo(order);

  return (
    <>
      <ClearCart />
      <div className="flex items-start gap-3">
        {paid ? (
          <CircleCheck className="mt-1 size-7 shrink-0 text-clearwater" aria-hidden />
        ) : (
          <Clock className="mt-1 size-7 shrink-0 text-sediment" aria-hidden />
        )}
        <div>
          <h1 className="text-3xl font-bold font-plate" data-testid="order-heading">
            {held
              ? "Payment received, we're checking your order"
              : paid
                ? "Thanks, your order is in"
                : "We're confirming your payment"}
          </h1>
          <p className="mt-1 text-housing-500" data-testid="order-number">
            Order {order.number}
            {paid ? " is paid." : ". This usually takes a few seconds."}
          </p>
          {held && (
            <p className="mt-2 text-housing-700" data-testid="order-held">
              Before it ships, a person checks this order. Nothing in it ships, and no subscription in it starts, until
              that check is done. You don&apos;t need to pay again.
            </p>
          )}
        </div>
      </div>

      {!paid && (
        <a href="" className="mt-5 btn text-sm btn-outline">
          Check again
        </a>
      )}

      {paid && !held && nextShip && (
        <section className="mt-6 rounded-panel border border-clearwater/40 bg-clearwater-100 p-5">
          <h2 className="font-semibold">Your subscription is set up</h2>
          <p className="mt-1 text-sm text-housing-700">
            The next one ships {dateFmt.format(nextShip)}, a week before this filter is due. Skip, move or pause it in
            My filters, or switch to hand delivery if you&apos;re in our area.
          </p>
          <Link href="/account/subscriptions" className="mt-4 btn text-sm btn-primary">
            Open my filters
          </Link>
        </section>
      )}

      <section className="mt-6 rounded-panel border border-line bg-white p-5">
        <h2 className="font-semibold">Order details</h2>
        {address && <p className="mt-1 text-sm text-housing-500">Ships to {address}</p>}
        <div className="mt-3">
          <OrderDetails lines={lineViews(order)} totals={order} />
        </div>
      </section>
      <p className="mt-6 text-sm">
        <Link href="/shop" className="font-semibold text-clearwater-600 underline underline-offset-2">
          Keep shopping
        </Link>
      </p>
    </>
  );
}
