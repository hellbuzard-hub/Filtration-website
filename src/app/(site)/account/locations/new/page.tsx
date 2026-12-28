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
      subtitle="A home or site with filters. Filters are grouped by location in My filters."
    >
      <Suspense fallback={<FormSkeleton />}>
        <Gate />
      </Suspense>
    </AuthShell>
  );
}

async function Gate() {
  const session = await requireUser("/account/locations/new");
  // Next.js keeps this page in memory, so a half-typed address must not wait there for the next customer.
  return <LocationForm key={session.user.id} />;
}
