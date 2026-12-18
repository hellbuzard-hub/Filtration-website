import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-guards";
import { loadStaffSchedule, SCHEDULE_HORIZON_DAYS } from "@/lib/data/operations";
import { CHARGE_LABEL, JOB_FOR_PLAN, JOB_LABEL, type Stop } from "@/lib/operations/schedule";
import { inServiceArea } from "@/lib/service-area";
import { today } from "@/lib/today";

export const metadata: Metadata = { title: "Deliveries and visits", robots: { index: false } };

// Due dates are calendar days stored at UTC midnight.
const dayFmt = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const fmtDay = (iso: string) => dayFmt.format(new Date(`${iso}T00:00:00Z`));

export default function AdminSchedulePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold font-plate">Deliveries and visits</h1>
      <p className="mt-2 max-w-prose text-sm text-housing-500" data-testid="schedule-prototype-note">
        Prototype for staff. This page only reads what customers have scheduled; it doesn&apos;t book, assign or record
        visits, and it sends nothing to customers.
      </p>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-panel bg-media-deep" />}>
        <Schedule />
      </Suspense>
    </div>
  );
}

async function Schedule() {
  await requireAdmin("/admin/schedule");
  const day = await today();
  const schedule = await loadStaffSchedule(day);
  const stops = schedule.days.reduce((n, d) => n + d.stops.length, 0);

  return (
    <>
      <dl className="mt-8 grid gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-3">
        <div className="bg-white p-4">
          <dt className="text-sm text-housing-500">Showing</dt>
          <dd className="mt-1 font-semibold">Overdue, and due by {fmtDay(schedule.through)}</dd>
        </div>
        <div className="bg-white p-4">
          <dt className="text-sm text-housing-500">Stops at an address</dt>
          <dd className="mt-1 font-semibold" data-testid="schedule-in-person">
            {schedule.inPersonStops} of {stops}
          </dd>
        </div>
        <div className="bg-white p-4">
          <dt className="text-sm text-housing-500">Subscriptions shown</dt>
          <dd className="mt-1 font-semibold">{schedule.livemode ? "Live" : "Test (sandbox)"}</dd>
        </div>
      </dl>

      {schedule.days.length === 0 ? (
        <p className="mt-8 rounded-panel border border-line bg-white p-5" data-testid="schedule-empty">
          Nothing is due in the next {SCHEDULE_HORIZON_DAYS} days.
        </p>
      ) : (
        schedule.days.map((d) => (
          <section key={d.date} className="mt-10" aria-labelledby={`day-${d.date}`}>
            <h2 id={`day-${d.date}`} className="text-lg font-semibold">
              {d.overdue
                ? `Overdue, due ${fmtDay(d.date)}`
                : d.date === day
                  ? `Today, ${fmtDay(d.date)}`
                  : fmtDay(d.date)}
            </h2>
            <ul className="mt-3 space-y-3">
              {d.stops.map((s) => (
                <StopCard key={s.key} stop={s} />
              ))}
            </ul>
          </section>
        ))
      )}

      <section className="mt-12 rounded-panel border border-line bg-white p-5" aria-labelledby="not-built">
        <h2 id="not-built" className="font-semibold">
          Not built yet
        </h2>
        <p className="mt-1 text-sm text-housing-500">
          Time windows and booking, assigning a driver or technician, routes, marking a visit done, customer messages,
          phone numbers and in-person payment. Until these exist, arrange each visit directly with the customer.
        </p>
      </section>
    </>
  );
}

function StopCard({ stop }: { stop: Stop }) {
  const inArea = inServiceArea(stop.place.postalCode);
  return (
    <li className="rounded-panel border border-line bg-white p-4" data-testid="schedule-stop" data-key={stop.key}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold">
          {stop.place.name}
          <span className="font-normal text-housing-500">
            {" "}
            ({stop.place.kind === "business" ? "business" : "home"})
          </span>
        </h3>
        <p className="text-sm" data-testid="schedule-jobs">
          {stop.kinds.map((k) => JOB_LABEL[k]).join(", ")}
        </p>
      </div>
      <p className="mt-1 text-sm">{stop.place.address}</p>
      <p className="text-sm text-housing-500">{stop.place.customer}</p>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span className={inArea ? "text-clearwater-600" : "text-housing-700"} data-testid="schedule-area">
          {inArea ? "In the service area" : "Outside the service area"}
        </span>
        <span data-testid="schedule-charge">{CHARGE_LABEL[stop.charge]}</span>
      </p>
      {stop.warnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-alert" data-testid="schedule-warnings">
          {stop.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[32rem] text-left text-sm">
          <thead className="text-housing-500">
            <tr>
              <th className="py-1 pr-3 font-normal">Filter</th>
              <th className="py-1 pr-3 font-normal">Product</th>
              <th className="py-1 pr-3 font-normal">Qty</th>
              <th className="py-1 font-normal">Job</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {stop.filters.map((f) => (
              <tr key={f.subscriptionId}>
                <td className="py-1.5 pr-3">{f.label}</td>
                <td className="py-1.5 pr-3">
                  {f.product} <span className="text-housing-500">{f.sku}</span>
                </td>
                <td className="py-1.5 pr-3">{f.quantity}</td>
                <td className="py-1.5">{JOB_LABEL[JOB_FOR_PLAN[f.plan]]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </li>
  );
}
