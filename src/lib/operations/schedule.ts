// Staff schedule for deliveries and visits. A prototype that only reads: it
// groups what is due into one stop per location and date, so staff can see the
// in-person work ahead. Nothing here books, assigns, routes or records a visit;
// the site has no place to store those yet. Pure functions, unit tested in
// tests/unit/operations.test.ts.

import { inServiceArea } from "@/lib/service-area";
import type { PlanId } from "@/lib/subscriptions/plans";
import { addDays } from "@/lib/subscriptions/schedule";

/** What a stop asks of staff, from least to most hands-on. */
export const JOB_KINDS = ["ship", "delivery", "replacement", "service"] as const;
export type JobKind = (typeof JOB_KINDS)[number];

export const JOB_FOR_PLAN: Record<PlanId, JobKind> = {
  value: "ship",
  good: "delivery",
  best: "replacement",
  industrial: "service",
};

export const JOB_LABEL: Record<JobKind, string> = {
  ship: "Ship",
  delivery: "Hand delivery",
  replacement: "Replacement visit",
  service: "Industrial service visit",
};

/** Only shipping is done without going to the address. */
export const inPerson = (kind: JobKind) => kind !== "ship";

/** One active filter subscription with a due date. */
export type DueFilter = {
  subscriptionId: string;
  locationId: string;
  /** yyyy-mm-dd */
  dueOn: string;
  plan: PlanId;
  label: string;
  product: string;
  sku: string;
  quantity: number;
};

export type StopPlace = {
  name: string;
  kind: "home" | "business";
  address: string;
  postalCode: string;
  customer: string;
};

/** The renewal charge for a stop, as the billing run left it. */
export type ChargeState = "not-charged" | "pending" | "failed" | "review" | "paid";

export const CHARGE_LABEL: Record<ChargeState, string> = {
  "not-charged": "Not charged yet",
  pending: "Charge in progress",
  failed: "Card declined",
  review: "Held for review",
  paid: "Paid",
};

export type Stop = {
  /** Same as the renewal order's billing key, so the charge can be found. */
  key: string;
  date: string;
  overdue: boolean;
  locationId: string;
  place: StopPlace;
  /** Every kind of job at this stop, least hands-on first. */
  kinds: JobKind[];
  filters: DueFilter[];
  charge: ChargeState;
  /** Something staff should check before going: plain words, one per line. */
  warnings: string[];
};

export type Day = { date: string; overdue: boolean; stops: Stop[] };

export type Schedule = {
  from: string;
  through: string;
  days: Day[];
  /** Stops that need someone at the address (not shipping only). */
  inPersonStops: number;
  /** Stops by job kind; a stop with two kinds counts in both. */
  stopsByKind: Record<JobKind, number>;
};

export const stopKey = (locationId: string, date: string) => `renewal:${locationId}:${date}`;

/**
 * Groups due filters into stops, one per location and due date, then by day.
 * Overdue work (due before today) is gathered under its own date and listed
 * first. Filters due after today + horizonDays are left out.
 */
export function buildSchedule(input: {
  filters: DueFilter[];
  places: ReadonlyMap<string, StopPlace>;
  charges: ReadonlyMap<string, ChargeState>;
  today: string;
  horizonDays: number;
}): Schedule {
  const { filters, places, charges, today, horizonDays } = input;
  const through = addDays(today, horizonDays);
  const stops = new Map<string, Stop>();

  for (const f of filters) {
    if (f.dueOn > through) continue;
    const place = places.get(f.locationId);
    if (!place) continue;
    const key = stopKey(f.locationId, f.dueOn);
    const stop = stops.get(key) ?? {
      key,
      date: f.dueOn,
      overdue: f.dueOn < today,
      locationId: f.locationId,
      place,
      kinds: [],
      filters: [],
      charge: charges.get(key) ?? "not-charged",
      warnings: [],
    };
    stop.filters.push(f);
    stops.set(key, stop);
  }

  const stopsByKind: Record<JobKind, number> = { ship: 0, delivery: 0, replacement: 0, service: 0 };
  let inPersonStops = 0;
  for (const stop of stops.values()) {
    stop.filters.sort((a, b) => a.label.localeCompare(b.label));
    const kinds = new Set(stop.filters.map((f) => JOB_FOR_PLAN[f.plan]));
    stop.kinds = JOB_KINDS.filter((k) => kinds.has(k));
    for (const k of stop.kinds) stopsByKind[k]++;
    if (stop.kinds.some(inPerson)) {
      inPersonStops++;
      if (!inServiceArea(stop.place.postalCode))
        stop.warnings.push("Outside the local service area. Only shipping is offered at this ZIP.");
    }
    if (stop.charge === "failed") stop.warnings.push("The card was declined. Hold the filters until it's paid.");
    if (stop.charge === "review") stop.warnings.push("The payment is held for review. Check it before going.");
  }

  const days = new Map<string, Day>();
  const ordered = [...stops.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.place.name.localeCompare(b.place.name) || a.key.localeCompare(b.key),
  );
  for (const stop of ordered) {
    const day = days.get(stop.date) ?? { date: stop.date, overdue: stop.overdue, stops: [] };
    day.stops.push(stop);
    days.set(stop.date, day);
  }

  return { from: today, through, days: [...days.values()], inPersonStops, stopsByKind };
}

/** The renewal order's state as staff need it. Paid orders move the filter on, so they rarely show here. */
export function chargeState(order: { status: string; needsReview: boolean }): ChargeState {
  if (order.needsReview) return "review";
  switch (order.status) {
    case "PAID":
      return "paid";
    case "PAYMENT_FAILED":
      return "failed";
    case "PENDING":
      return "pending";
    default:
      return "not-charged";
  }
}
