import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { NewSubscriptionForm } from "@/components/account/new-subscription-form";
import { requireUser } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { inServiceArea } from "@/lib/service-area";
import { today } from "@/lib/today";

export const metadata: Metadata = { title: "Add a filter", robots: { index: false } };

export default function NewSubscriptionPage() {
  return (
    <AuthShell wide title="Add a filter" subtitle="We'll schedule the next one from the date you last replaced it.">
      <Suspense fallback={<FormSkeleton />}>
        <Form />
      </Suspense>
    </AuthShell>
  );
}

async function Form() {
  const session = await requireUser("/account/subscriptions/new");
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
          select: { id: true, name: true, priceCents: true, merv: true, depthIn: true },
        },
      },
    }),
  ]);
  if (locations.length === 0) redirect("/account/locations/new");

  return (
    <NewSubscriptionForm
      today={day}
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
