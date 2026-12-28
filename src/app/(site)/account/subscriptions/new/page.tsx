import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { LocationForm } from "@/components/account/location-form";
import { NewSubscriptionForm } from "@/components/account/new-subscription-form";
import { OpeningNote } from "@/components/layout/opening-note";
import { requireUser } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { inServiceArea } from "@/lib/service-area";
import { addFilterUrl, readChoice } from "@/lib/subscriptions/add-filter";
import { today } from "@/lib/today";

export const metadata: Metadata = { title: "Add a filter", robots: { index: false } };

export default function NewSubscriptionPage({ searchParams }: PageProps<"/account/subscriptions/new">) {
  return (
    <AuthShell wide title="Add a filter" subtitle="We'll schedule the next visit from the date you last replaced it.">
      <OpeningNote className="mb-5" />
      <Suspense fallback={<FormSkeleton />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/subscriptions/new">, "searchParams">) {
  const choice = readChoice(await searchParams);
  const session = await requireUser(addFilterUrl(choice));
  const [day, locations, products] = await Promise.all([
    today(),
    db().location.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, postalCode: true, industrialService: true },
    }),
    db().product.findMany({
      where: { active: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        category: true,
        ratedDays: true,
        variants: {
          where: { active: true },
          orderBy: [{ depthIn: "asc" }, { widthIn: "asc" }, { heightIn: "asc" }, { name: "asc" }],
          select: { id: true, sku: true, name: true, priceCents: true, merv: true, depthIn: true },
        },
      },
    }),
  ]);
  // Next.js keeps this page in memory. The key starts a clean form for each pick and each customer.
  const key = `${session.user.id} ${addFilterUrl(choice)}`;

  // Asked for here, not by redirecting: a redirect would run again when the customer comes back to this page.
  if (locations.length === 0) {
    return (
      <>
        <p className="mb-5">First, add the home or business it&apos;s at.</p>
        <LocationForm key={key} choice={choice} />
      </>
    );
  }

  return (
    <NewSubscriptionForm
      key={key}
      today={day}
      initialSku={choice.sku}
      initialPlan={choice.plan}
      // Only ever one of this customer's own locations.
      initialLocationId={locations.find((l) => l.id === choice.location)?.id}
      locations={locations.map((l) => ({
        id: l.id,
        name: l.name,
        handService: inServiceArea(l.postalCode),
        industrial: l.industrialService,
      }))}
      products={products.filter((p) => p.variants.length > 0)}
    />
  );
}
