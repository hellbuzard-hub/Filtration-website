// Pure scheduling rules for filter subscriptions. No I/O: shared by the hub UI
// now and by the server (renewal jobs, webhooks) once subscriptions are live.

import { isPlanId, planAllowed, type PlanContext, type PlanId } from "./plans";

const DAY_MS = 86_400_000;
/** Ship this many days before the filter is due, so the new one is on hand. */
const LEAD_DAYS = 7;
/** Show "replace soon" styling inside this window. */
const DUE_SOON_DAYS = 14;
export const INTERVAL_OPTIONS = [30, 60, 90, 180, 270, 365, 730] as const;

/** "every 3 months", "every year", "every 2 years" for a rated life in days. */
export function intervalText(days: number) {
  if (days % 365 === 0) return days === 365 ? "every year" : `every ${days / 365} years`;
  const months = Math.round(days / 30);
  if (months >= 1 && Math.abs(months * 30 - days) <= 5) return months === 1 ? "every month" : `every ${months} months`;
  return `every ${days} days`;
}

/** "Every 3 months", for labels. */
export const intervalLabel = (days: number) => {
  const t = intervalText(days);
  return t[0].toUpperCase() + t.slice(1);
};

export type SubscribedFilter = {
  id: string;
  /** Where it's installed, in the customer's words: "Kitchen fridge", "Line 2 prefilter". */
  label: string;
  product: string;
  sku: string;
  quantity: number;
  unitPriceCents: number;
  /** Manufacturer-rated life in days; the default interval. */
  ratedDays: number;
  intervalDays: number;
  /** ISO date (yyyy-mm-dd) the current filter was installed. */
  installedOn: string;
  /** ISO date of the next shipment, or null while paused. */
  nextShipOn: string | null;
  paused: boolean;
  /** Service plan: shipped, hand delivered or hand replaced. */
  plan: PlanId;
};

export type Location = {
  id: string;
  name: string;
  address: string;
  kind: "home" | "business";
  poNumber?: string;
  /** Inside the hand delivery and replacement area (decided by ZIP code). */
  handService: boolean;
  /** Has an Industrial service contract: every filter here is on the industrial plan. */
  industrialService?: boolean;
  filters: SubscribedFilter[];
};

const toDay = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, days: number) => isoDay(toDay(iso) + days * DAY_MS);
export const daysBetween = (fromIso: string, toIso: string) => Math.round((toDay(toIso) - toDay(fromIso)) / DAY_MS);

/** The same day `months` later, or that month's last day if it's shorter (Jan 31 + 1 is Feb 28). */
export function addMonths(iso: string, months: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const index = y * 12 + (m - 1) + months;
  const year = Math.floor(index / 12);
  const month = index - year * 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return isoDay(Date.UTC(year, month, Math.min(d, lastDay)));
}

/**
 * Where a subscription stands once a shipment goes out on `shippedOn`: the new
 * filter goes in about a week later, when the old one is due, and the next
 * shipment leaves one interval after this one.
 */
export function afterShipment(shippedOn: string, intervalDays: number) {
  return { installedOn: addDays(shippedOn, LEAD_DAYS), nextShipOn: addDays(shippedOn, intervalDays) };
}

export function dueOn(f: SubscribedFilter) {
  return addDays(f.installedOn, f.intervalDays);
}

/** Share of service life used, 0..1 (clamped). */
export function lifeUsed(f: SubscribedFilter, today: string) {
  return Math.min(1, Math.max(0, daysBetween(f.installedOn, today) / f.intervalDays));
}

export type FilterStatus = "paused" | "overdue" | "due-soon" | "ok";

export function status(f: SubscribedFilter, today: string): FilterStatus {
  if (f.paused) return "paused";
  const left = daysBetween(today, dueOn(f));
  if (left < 0) return "overdue";
  if (left <= DUE_SOON_DAYS) return "due-soon";
  return "ok";
}

/** Default next shipment: LEAD_DAYS before due, never in the past. */
export function defaultShipOn(f: Pick<SubscribedFilter, "installedOn" | "intervalDays">, today: string) {
  const ideal = addDays(f.installedOn, f.intervalDays - LEAD_DAYS);
  return toDay(ideal) < toDay(today) ? today : ideal;
}

export type HubAction =
  | { type: "skip"; id: string }
  | { type: "shipNow"; id: string }
  | { type: "setInterval"; id: string; intervalDays: number }
  | { type: "pause"; id: string }
  | { type: "resume"; id: string }
  | { type: "setQuantity"; id: string; quantity: number }
  | { type: "setPlan"; id: string; plan: PlanId };

export const MAX_QUANTITY = 500;

export type ActionContext = PlanContext;

/**
 * Applies one customer action to a filter. Invalid input leaves it unchanged.
 * Without a context, in-person plans are refused (safe default).
 */
export function applyAction(
  f: SubscribedFilter,
  action: HubAction,
  today: string,
  ctx: ActionContext = { handService: false },
): SubscribedFilter {
  if (action.id !== f.id) return f;
  switch (action.type) {
    case "skip":
      // Push the next shipment back one interval.
      return f.paused || !f.nextShipOn ? f : { ...f, nextShipOn: addDays(f.nextShipOn, f.intervalDays) };
    case "shipNow":
      return f.paused ? f : { ...f, nextShipOn: today };
    case "setInterval": {
      if (!(INTERVAL_OPTIONS as readonly number[]).includes(action.intervalDays)) return f;
      const next = { ...f, intervalDays: action.intervalDays };
      return f.paused ? next : { ...next, nextShipOn: defaultShipOn(next, today) };
    }
    case "pause":
      return { ...f, paused: true, nextShipOn: null };
    case "resume":
      return f.paused ? { ...f, paused: false, nextShipOn: defaultShipOn(f, today) } : f;
    case "setQuantity":
      return Number.isInteger(action.quantity) && action.quantity >= 1 && action.quantity <= MAX_QUANTITY
        ? { ...f, quantity: action.quantity }
        : f;
    case "setPlan":
      return isPlanId(action.plan) && planAllowed(action.plan, ctx) ? { ...f, plan: action.plan } : f;
  }
}

export type Shipment = { date: string; locationId: string; items: { filter: SubscribedFilter }[] };

/** Upcoming shipments, one per location and date, soonest first. */
export const upcomingShipments = (locations: Location[]) => groupShipments(locations, (nextShipOn) => [nextShipOn]);

/** Every shipment up to `days` from today, so a monthly filter is in about three of them over 90 days. */
export function shipmentsWithin(locations: Location[], today: string, days: number) {
  const lastDay = addDays(today, days);
  return groupShipments(locations, (nextShipOn, intervalDays) => {
    const dates: string[] = [];
    for (let date = nextShipOn; date <= lastDay; date = addDays(date, intervalDays)) dates.push(date);
    return dates;
  });
}

/** Puts every filter due at a location on the same day in one shipment, soonest first. */
function groupShipments(
  locations: Location[],
  datesFor: (nextShipOn: string, intervalDays: number) => string[],
): Shipment[] {
  const map = new Map<string, Shipment>();
  for (const loc of locations) {
    for (const f of loc.filters) {
      if (f.paused || !f.nextShipOn) continue;
      for (const date of datesFor(f.nextShipOn, f.intervalDays)) {
        const key = `${date}|${loc.id}`;
        const s = map.get(key) ?? { date, locationId: loc.id, items: [] };
        s.items.push({ filter: f });
        map.set(key, s);
      }
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || a.locationId.localeCompare(b.locationId));
}

/**
 * Turns a location's Industrial service on or off. On: every filter moves to
 * the industrial plan. Off: every filter drops to Value, the plan open to any
 * address; the customer can then pick Good or Best per filter.
 */
export function setIndustrialService(loc: Location, on: boolean): Location {
  if (on && !(loc.kind === "business" && loc.handService)) return loc;
  if (!!loc.industrialService === on) return loc;
  const plan: PlanId = on ? "industrial" : "value";
  return { ...loc, industrialService: on, filters: loc.filters.map((f) => ({ ...f, plan })) };
}
