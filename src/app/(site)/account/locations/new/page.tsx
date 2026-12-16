import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthShell, FormSkeleton } from "@/components/account/auth-shell";
import { LocationForm } from "@/components/account/location-form";
import { requireUser } from "@/lib/auth-guards";

export const metadata: Metadata = { title: "Add a location", robots: { index: false } };

export default function NewLocationPage() {
  return (
    <AuthShell
      wide
      title="Add a location"
      subtitle="A home or site with filters. Filters are grouped by location in the hub."
    >
      <Suspense fallback={<FormSkeleton />}>
        <Gate />
      </Suspense>
    </AuthShell>
  );
}

async function Gate() {
  await requireUser("/account/locations/new");
  return <LocationForm />;
}
