import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { facilityTypeLabel, flowUnitLabel, requestServiceLabel, responseLevelLabel } from "@/lib/requests";
import { inServiceArea } from "@/lib/service-area";
import { deleteRequestAction, markAnsweredAction, reopenAction } from "./actions";

export const metadata: Metadata = { title: "Service requests", robots: { index: false, follow: false } };

const STATUS = { NEW: "Open", ANSWERED: "Answered", CLOSED: "Closed" } as const;

const PAGE_SIZE = 100;

/** ?page= as a whole number from 1. Anything else is the first page. */
const pageNumber = (raw: unknown) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1;
};

const ohioTime = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  dateStyle: "medium",
  timeStyle: "short",
});

export default function RequestsPage({ searchParams }: PageProps<"/admin/requests">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold font-plate">Service requests</h1>
      <Suspense fallback={<div className="mt-6 h-64 animate-pulse rounded-panel bg-media-deep" />}>
        <Requests searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Requests({ searchParams }: Pick<PageProps<"/admin/requests">, "searchParams">) {
  await requireAdmin();
  const page = pageNumber((await searchParams).page);
  // The enum's order puts open requests first.
  const found = await db().serviceRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    // One more than fits, to know whether there is a next page.
    take: PAGE_SIZE + 1,
  });
  const requests = found.slice(0, PAGE_SIZE);
  const pages = (page > 1 || found.length > PAGE_SIZE) && (
    <nav aria-label="Pages of requests" className="mt-6 flex flex-wrap gap-3">
      {page > 1 && (
        <Link href={page === 2 ? "/admin/requests" : `/admin/requests?page=${page - 1}`} className="btn btn-outline">
          Previous page
        </Link>
      )}
      {found.length > PAGE_SIZE && (
        <Link href={`/admin/requests?page=${page + 1}`} className="btn btn-outline">
          Next page
        </Link>
      )}
    </nav>
  );

  if (requests.length === 0) {
    return (
      <>
        <p className="mt-6 rounded-panel border border-line bg-white p-6 text-housing-500">
          {page > 1 ? "No requests on this page." : "No requests yet."}
        </p>
        {page > 1 && (
          <Link href="/admin/requests" className="mt-6 btn btn-outline">
            First page
          </Link>
        )}
      </>
    );
  }

  return (
    <>
      <ul className="mt-6 space-y-4">
        {requests.map((r) => {
          const rows: [string, string | null][] = [
            ["Status", STATUS[r.status]],
            ["Received", `${ohioTime.format(r.createdAt)} Ohio time`],
            ["Phone", r.phone],
            ["Organization", r.organization],
            ["Kind of place", facilityTypeLabel(r.facilityType)],
            ["ZIP code", `${r.postalCode} (${inServiceArea(r.postalCode) ? "in" : "outside"} the service area)`],
            ["Square feet", r.squareFeet?.toLocaleString("en-US") ?? null],
            ["Doors or filters", r.filterCount?.toLocaleString("en-US") ?? null],
            [
              "Flow rate",
              r.flowRate && r.flowUnit
                ? `${Number(r.flowRate).toLocaleString("en-US")} ${flowUnitLabel(r.flowUnit)}`
                : null,
            ],
            ["Services", r.services.map(requestServiceLabel).join(", ")],
            ["Response time", responseLevelLabel(r.responseLevel)],
            ["Message", r.message],
          ];
          return (
            <li key={r.id} className="rounded-panel border border-line bg-white p-5">
              <h2 className="text-lg font-semibold break-words">{r.name}</h2>
              <a href={`mailto:${r.email}`} className="font-semibold break-all text-clearwater-600 underline">
                {r.email}
              </a>
              <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
                {rows.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="font-semibold">{label}</dt>
                    <dd className="min-w-0 break-words whitespace-pre-wrap">{value || "Not given"}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap items-start gap-3">
                <form action={r.status === "NEW" ? markAnsweredAction : reopenAction}>
                  <input type="hidden" name="id" value={r.id} />
                  <button type="submit" className="btn text-sm btn-outline">
                    {r.status === "NEW" ? "Mark answered" : "Reopen"}
                  </button>
                </form>
                {/* Two steps without scripts: open, then confirm. */}
                <details>
                  <summary className="btn cursor-pointer text-sm btn-outline">Delete</summary>
                  <form action={deleteRequestAction} className="mt-2">
                    <input type="hidden" name="id" value={r.id} />
                    <p className="text-sm text-housing-500">This removes the request for good.</p>
                    <button type="submit" className="mt-2 btn text-sm btn-ink">
                      Delete this request
                    </button>
                  </form>
                </details>
              </div>
            </li>
          );
        })}
      </ul>
      {pages}
    </>
  );
}
