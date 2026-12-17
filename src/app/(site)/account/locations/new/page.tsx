import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { LocationForm } from "@/components/account/location-form";
import { requireUser } from "@/lib/auth-guards";

export const metadata: Metadata = { title: "Add a location", robots: { index: false } };

export default function NewLocationPage({ searchParams }: PageProps<"/account/locations/new">) {
  return (
    <AuthShell
      wide
      title="Add a location"
      subtitle="A home or site with filters. Filters are grouped by location in the hub."
    >
      <Suspense fallback={<FormSkeleton />}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function Gate({ searchParams }: Pick<PageProps<"/account/locations/new">, "searchParams">) {
  const { next } = await searchParams;
  const toCheckout = next === "/checkout";
  await requireUser(toCheckout ? "/account/locations/new?next=/checkout" : "/account/locations/new");
  return <LocationForm next={toCheckout ? "/checkout" : undefined} />;
}
