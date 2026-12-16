import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { SubscriptionHub } from "@/components/hub/subscription-hub";
import { sampleLocations } from "@/lib/subscriptions/sample";
import { isoDay } from "@/lib/subscriptions/schedule";

export const metadata: Metadata = { title: "Sample subscription hub", robots: { index: false } };

export default function SampleHubPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-7xl animate-pulse px-4 py-10 sm:px-6" />}>
      <Hub />
    </Suspense>
  );
}

/** Per request: the hub is always computed against today's date (UTC). */
async function getToday() {
  await connection();
  return isoDay(Date.now());
}

async function Hub() {
  const today = await getToday();
  return <SubscriptionHub initial={sampleLocations(today)} today={today} />;
}
