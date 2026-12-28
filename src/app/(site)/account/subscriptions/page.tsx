import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionHub } from "@/components/hub/subscription-hub";
import { OpeningNote } from "@/components/layout/opening-note";
import { requireUser } from "@/lib/auth-guards";
import { loadHub } from "@/lib/data/subscriptions";
import { today } from "@/lib/today";
import { updateIndustrialService, updateSubscription } from "./actions";

export const metadata: Metadata = { title: "Your filters", robots: { index: false } };

export default function SubscriptionsPage({ searchParams }: PageProps<"/account/subscriptions">) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-7xl animate-pulse px-4 py-10 sm:px-6" />}>
      <Hub searchParams={searchParams} />
    </Suspense>
  );
}

async function Hub({ searchParams }: Pick<PageProps<"/account/subscriptions">, "searchParams">) {
  const session = await requireUser("/account/subscriptions");
  const [day, locations, { location }] = await Promise.all([today(), loadHub(session.user.id), searchParams]);
  // Only ever selects one of this customer's own locations.
  const initialId = locations.find((l) => l.id === location)?.id;
  return (
    <>
      <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <OpeningNote />
      </div>
      <SubscriptionHub
        key={initialId}
        initial={locations}
        initialLocationId={initialId}
        today={day}
        persist={updateSubscription}
        persistService={updateIndustrialService}
      />
    </>
  );
}
