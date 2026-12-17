import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutView } from "@/components/checkout/checkout-view";
import { currentSession } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { formatAddress } from "@/lib/data/subscriptions";
import { paymentReadiness } from "@/lib/payments/readiness";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage({ searchParams }: PageProps<"/checkout">) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold font-plate sm:text-4xl">Checkout</h1>
      <Suspense fallback={<div className="mt-8 h-96 animate-pulse rounded-panel bg-media-deep" />}>
        <Checkout searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Checkout({ searchParams }: Pick<PageProps<"/checkout">, "searchParams">) {
  // The session first: it waits for the request, so the payment check never runs while prerendering.
  const [session, { cancelled }] = await Promise.all([currentSession(), searchParams]);
  const userId = session?.user?.id;
  const [locations, payments] = await Promise.all([
    userId
      ? db().location.findMany({
          where: { userId },
          orderBy: { createdAt: "asc" },
          select: { id: true, name: true, line1: true, line2: true, city: true, region: true, postalCode: true },
        })
      : [],
    paymentReadiness(),
  ]);
  return (
    <CheckoutView
      signedIn={!!userId}
      addresses={locations.map((l) => ({ id: l.id, name: l.name, address: formatAddress(l) }))}
      cancelled={cancelled === "1"}
      paymentReady={payments.ready}
      paymentDown={!payments.ready && payments.reason === "stripe_unreachable"}
    />
  );
}
