import type { Metadata } from "next";
import { OpeningNote } from "@/components/layout/opening-note";
import { RequestForm } from "@/components/request/request-form";
import { BRAND } from "@/lib/brand";
import { FACILITY_TYPES, REQUEST_SERVICES } from "@/lib/requests";

export const metadata: Metadata = {
  title: "Request service",
  description: `Tell ${BRAND} about the place and what it needs. One of the owners reads every request and replies by email.`,
  alternates: { canonical: "/request" },
};

// The page waits for the query string instead of streaming the form in later,
// so the form is in the HTML and can be used without JavaScript.
export const instant = false;

export default async function RequestPage({ searchParams }: PageProps<"/request">) {
  // Untrusted input: only values found in our own lists are used.
  const query = await searchParams;
  const facilityType = FACILITY_TYPES.find((f) => f.id === query.for)?.id;
  const wanted = [query.service].flat();
  const services = REQUEST_SERVICES.filter((s) => wanted.includes(s.id)).map((s) => s.id);

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold font-plate sm:text-4xl">Request service</h1>
      <p className="mt-3 leading-relaxed text-housing-500">
        Tell us about the place and what it needs. One of the owners reads every request and replies by email. Nothing
        is booked or charged until you agree to it in writing.
      </p>
      <OpeningNote className="mt-3" />
      <div className="mt-8">
        {/* The key starts a fresh form when a link preselects something else. */}
        <RequestForm key={`${facilityType}:${services}`} facilityType={facilityType} services={services} />
      </div>
    </div>
  );
}
