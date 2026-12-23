import type { Metadata } from "next";
import { Suspense } from "react";
import { SubscriptionHub } from "@/components/hub/subscription-hub";
import { sampleLocations } from "@/lib/subscriptions/sample";
import { today } from "@/lib/today";

export const metadata: Metadata = { title: "Sample subscription hub", robots: { index: false } };

export default function SampleHubPage() {
  return (
    <Suspense fallback={<div className="mx-auto h-96 max-w-7xl animate-pulse px-4 py-10 sm:px-6" />}>
      <Hub />
    </Suspense>
  );
}

async function Hub() {
  const day = await today();
  return <SubscriptionHub initial={sampleLocations(day)} today={day} />;
}
