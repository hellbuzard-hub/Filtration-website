// Pure scheduling rules for filter subscriptions. No I/O: shared by the hub UI
// now and by the server (renewal jobs, webhooks) once subscriptions are live.

import { dayCharge, industrialVisitCharge, visitCharge, visitName } from "./visits";
import { isPlanId, planAllowed, type PlanContext, type PlanId } from "./plans";

const DAY_MS = 86_400_000;
/** Visit this many days before the filter is due. */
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
  /** Air filters only: rating and thickness set the visit price. */
  merv?: number | null;
  depthIn?: number | null;
  /** Manufacturer-rated life in days; the default interval. */
  ratedDays: number;
  intervalDays: number;
  /** ISO date (yyyy-mm-dd) the current filter was installed. */
  installedOn: string;
  /** ISO date of the next visit, or null while paused. */
  nextShipOn: string | null;
  paused: boolean;
  /** Replaced on an Essential, Signature, Reserve or Industrial visit; "value" means no plan chosen. */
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

const OHIO = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
/** The date in Ohio, where we work, as yyyy-mm-dd. In the evening it's a day behind UTC. */
export function localDay(ms: number) {
  const part = Object.fromEntries(OHIO.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${part.year}-${part.month}-${part.day}`;
}

export const addDays = (iso: string, days: number) => isoDay(toDay(iso) + days * DAY_MS);
export const daysBetween = (fromIso: string, toIso: string) => Math.round((toDay(toIso) - toDay(fromIso)) / DAY_MS);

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

/** Default next visit: LEAD_DAYS before due, never in the past. */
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
 * Without a context, plan changes are refused (safe default).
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
      // Push the next visit back one interval.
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
      if (!isPlanId(action.plan) || !planAllowed(action.plan, ctx)) return f;
      // A filter that had no plan starts its schedule now.
      return f.plan === "value" && !f.paused
        ? { ...f, plan: action.plan, nextShipOn: defaultShipOn(f, today) }
        : { ...f, plan: action.plan };
  }
}

export type Visit = { date: string; locationId: string; items: { filter: SubscribedFilter }[] };

/** Upcoming visits, one per location and date, soonest first. */
export function upcomingVisits(locations: Location[]): Visit[] {
  const map = new Map<string, Visit>();
  for (const loc of locations) {
    for (const f of loc.filters) {
      if (f.paused || !f.nextShipOn || f.plan === "value") continue;
      const key = `${f.nextShipOn}|${loc.id}`;
      const s = map.get(key) ?? { date: f.nextShipOn, locationId: loc.id, items: [] };
      s.items.push({ filter: f });
      map.set(key, s);
    }
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || a.locationId.localeCompare(b.locationId));
}

/**
 * Turns a location's Industrial service on or off. On: every filter moves to
 * the industrial plan. Off: filters have no plan, so nothing is scheduled or
 * charged until the customer picks one.
 */
export function setIndustrialService(loc: Location, on: boolean): Location {
  if (on && !(loc.kind === "business" && loc.handService)) return loc;
  if (!!loc.industrialService === on) return loc;
  const plan: PlanId = on ? "industrial" : "value";
  return { ...loc, industrialService: on, filters: loc.filters.map((f) => ({ ...f, plan })) };
}

/** What the customer pays the next time this filter is due: the whole visit, or nothing without a plan. */
export function nextCharge(loc: Location, f: SubscribedFilter, plan: PlanId = f.plan) {
  const own = { ...f, plan };
  if (plan === "value") return { name: visitName([own], plan), filters: f.quantity, totalCents: 0 };
  // Everything on the same plan and day is one visit.
  const others = loc.filters.filter(
    (o) => o.id !== f.id && !o.paused && o.plan === plan && f.nextShipOn !== null && o.nextShipOn === f.nextShipOn,
  );
  const items = [own, ...others];
  const { totalCents } = plan === "industrial" ? industrialVisitCharge(items) : visitCharge(items, plan);
  return { name: visitName(items, plan), filters: items.reduce((n, i) => n + i.quantity, 0), totalCents };
}

/** Total due over the next `days`, counting each repeat and pricing each day as one visit. */
export function dueWithin(locations: Location[], today: string, days: number) {
  let total = 0;
  for (const loc of locations) {
    const byDay = new Map<string, SubscribedFilter[]>();
    for (const f of loc.filters) {
      if (f.paused || !f.nextShipOn) continue;
      for (let d = f.nextShipOn; daysBetween(today, d) <= days; d = addDays(d, f.intervalDays))
        byDay.set(d, [...(byDay.get(d) ?? []), f]);
    }
    for (const items of byDay.values()) total += dayCharge(items);
  }
  return total;
}
