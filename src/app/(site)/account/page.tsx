import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Building2, CreditCard, House, LogOut } from "lucide-react";
import { CardSetupButton } from "@/components/account/card-setup-button";
import { requireUser } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { formatAddress } from "@/lib/data/subscriptions";
import { cardSelect, cardSummary } from "@/lib/payments/card";
import { cardExpiry, cardLabel } from "@/lib/payments/card-label";
import { notReadyMessage, paymentConfig, paymentLivemode, paymentReadiness } from "@/lib/payments/readiness";
import { syncSetupSession } from "@/lib/payments/webhooks";
import { inServiceArea, SERVICE_AREA_TEXT } from "@/lib/service-area";
import { signOutAction } from "./actions";
import { logError } from "@/lib/log";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-panel bg-media-deep" />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const [session, { setup_session }] = await Promise.all([requireUser("/account"), searchParams]);
  // Back from saving a card on Stripe: record it now in case the webhook is still on its way.
  if (typeof setup_session === "string" && /^cs_[A-Za-z0-9_]{6,200}$/.test(setup_session) && paymentConfig().ready) {
    await syncSetupSession(setup_session, session.user.id).catch((err) =>
      logError("[account] couldn't check the card setup", err),
    );
  }
  const [user, payments] = await Promise.all([
    db().user.findUnique({ where: { id: session.user.id }, select: cardSelect }),
    paymentReadiness(),
  ]);
  const card = user ? cardSummary(user, paymentLivemode()) : null;
  const locations = await db().location.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      kind: true,
      line1: true,
      line2: true,
      city: true,
      region: true,
      postalCode: true,
      _count: { select: { subscriptions: { where: { status: { in: ["ACTIVE", "PAUSED"] } } } } },
    },
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-plate">{session.user.name ?? "Your account"}</h1>
          <p className="mt-1 text-housing-500">{session.user.email}</p>
        </div>
        <form action={signOutAction}>
          <button type="submit" className="btn text-sm btn-outline">
            <LogOut className="size-4" aria-hidden /> Sign out
          </button>
        </form>
      </div>

      <section id="payment" aria-labelledby="payment-title" className="mt-10 scroll-mt-24">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="payment-title" className="text-lg font-semibold">
            Payment
          </h2>
          <Link href="/account/orders" className="btn text-sm btn-outline">
            Orders
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-panel border border-line bg-white p-5">
          <div className="flex min-w-0 flex-1 basis-72 gap-4">
            <CreditCard className="mt-0.5 size-5 shrink-0 text-clearwater" aria-hidden />
            <div>
              <p className="font-semibold" data-testid="card-on-file">
                {card ? `${cardLabel(card)}, ${cardExpiry(card)}` : "No card on file"}
              </p>
              <p className="text-sm text-housing-500">
                Subscription shipments and Industrial service are charged to this card when they&apos;re due.
              </p>
            </div>
          </div>
          <CardSetupButton
            label={card ? "Replace card" : "Add a card"}
            unavailable={payments.ready ? undefined : notReadyMessage(payments.reason)}
          />
        </div>
      </section>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Locations</h2>
        <div className="flex gap-2">
          <Link href="/account/locations/new" className="btn text-sm btn-outline">
            Add a location
          </Link>
          <Link href="/account/subscriptions" className="btn text-sm btn-primary">
            Open my filters
          </Link>
        </div>
      </div>

      {locations.length === 0 ? (
        <p className="mt-4 rounded-panel border border-line bg-white p-6 text-housing-500">
          No locations yet. Add the home or site your filters are at to start a subscription.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-panel border border-line bg-white">
          {locations.map((l) => {
            const Icon = l.kind === "HOME" ? House : Building2;
            const hand = inServiceArea(l.postalCode);
            return (
              <li key={l.id} className="flex gap-4 p-5">
                <Icon className="mt-0.5 size-5 shrink-0 text-clearwater" aria-hidden />
                <div className="min-w-0">
                  <p className="font-semibold">{l.name}</p>
                  <p className="text-sm text-housing-500">{formatAddress(l)}</p>
                  <p className="mt-1 text-sm">
                    {l._count.subscriptions} {l._count.subscriptions === 1 ? "filter" : "filters"}.{" "}
                    <span className={hand ? "text-clearwater-600" : "text-housing-500"}>
                      {hand ? "Hand delivery and replacement available." : "Shipping only."}
                    </span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-sm text-housing-500">Hand delivery and replacement are offered {SERVICE_AREA_TEXT}.</p>
    </>
  );
}
