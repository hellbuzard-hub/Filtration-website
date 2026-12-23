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

export default function NewSubscriptionPage({ searchParams }: PageProps<"/account/subscriptions/new">) {
  return (
    <AuthShell wide title="Add a filter" subtitle="We'll schedule the next visit from the date you last replaced it.">
      <Suspense fallback={<FormSkeleton />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/subscriptions/new">, "searchParams">) {
  const { sku: raw } = await searchParams;
  const sku = typeof raw === "string" && /^[A-Z0-9-]{3,40}$/.test(raw) ? raw : undefined;
  const session = await requireUser(`/account/subscriptions/new${sku ? `?sku=${sku}` : ""}`);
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
  if (locations.length === 0) redirect("/account/locations/new");

  return (
    <NewSubscriptionForm
      today={day}
      initialSku={sku}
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
