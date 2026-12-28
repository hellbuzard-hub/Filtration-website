import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Building2, House, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { formatAddress } from "@/lib/data/subscriptions";
import { inServiceArea, SERVICE_AREA_TEXT } from "@/lib/service-area";
import { signOutAction } from "./actions";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-panel bg-media-deep" />}>
        <Account />
      </Suspense>
    </div>
  );
}

async function Account() {
  const session = await requireUser("/account");
  const locations = await db().location.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      kind: true,
      line1: true,
      line2: true,
      city: true,
      region: true,
      postalCode: true,
      _count: { select: { subscriptions: { where: { status: { in: ["ACTIVE", "PAUSED"] } } } } },
    },
  });

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold font-plate">{session.user.name ?? "Your account"}</h1>
          <p className="mt-1 text-housing-500">{session.user.email}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {session.user.role === "ADMIN" && (
            <Link href="/admin/requests" className="btn text-sm btn-outline">
              Open requests
            </Link>
          )}
          <form action={signOutAction}>
            <button type="submit" className="btn text-sm btn-outline">
              <LogOut className="size-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Locations</h2>
        <div className="flex gap-2">
          <Link href="/account/locations/new" className="btn text-sm btn-outline">
            Add a location
          </Link>
          <Link href="/account/subscriptions" className="btn text-sm btn-primary">
            Open my filters
          </Link>
        </div>
      </div>

      {locations.length === 0 ? (
        <p className="mt-4 rounded-panel border border-line bg-white p-6 text-housing-500">
          No locations yet. Add the home or site your filters are at to set up your service.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-panel border border-line bg-white">
          {locations.map((l) => {
            const Icon = l.kind === "HOME" ? House : Building2;
            const hand = inServiceArea(l.postalCode);
            return (
              <li key={l.id} className="flex gap-4 p-5">
                <Icon className="mt-0.5 size-5 shrink-0 text-clearwater" aria-hidden />
                <div className="min-w-0">
                  <p className="font-semibold">{l.name}</p>
                  <p className="text-sm text-housing-500">{formatAddress(l)}</p>
                  <p className="mt-1 text-sm">
                    {l._count.subscriptions} {l._count.subscriptions === 1 ? "filter" : "filters"}.{" "}
                    <span className={hand ? "text-clearwater-600" : "text-housing-500"}>
                      {hand ? "Essential, Signature and Reserve visits available." : "Outside our visit area."}
                    </span>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-3 text-sm text-housing-500">
        Essential, Signature and Reserve visits are offered {SERVICE_AREA_TEXT}.
      </p>
    </>
  );
}
