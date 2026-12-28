// Prices for home and industrial visits. Pure data and arithmetic, shared by
// the home page, the hub and the server. A visit is priced as a whole, so two
// filters replaced on the same day are one visit, not two.
// Prices are proposals until supplier quotes are in.
import { INDUSTRIAL_SERVICE, planById, type PlanId } from "./plans";

export const MERV_RATINGS = [8, 11, 13] as const;
export type Merv = (typeof MERV_RATINGS)[number];
type ByMerv = Record<Merv, number>;

export type VisitPlanId = "good" | "best";

/** What one visit costs, filters included, by the highest MERV rating in it. */
export const VISIT_PRICE_CENTS: Record<VisitPlanId, ByMerv> = {
  good: { 8: 6500, 11: 6900, 13: 7500 },
  best: { 8: 9900, 11: 10500, 13: 11500 },
};
/**
 * Essential: a visit that replaces one air filter. It's stored as "good", like Signature,
 * and the visit is billed as Essential or Signature by how many air filters are in it.
 * Each price is Signature less one extra filter, so a second filter costs the same either way.
 */
export const BASE_VISIT_CENTS: ByMerv = { 8: 5300, 11: 5500, 13: 5900 };
/** 1-inch air filters covered by the visit price. */
export const INCLUDED_FILTERS: Record<VisitPlanId, number> = { good: 2, best: 4 };
/** Each 1-inch air filter beyond the included ones, by its own rating. */
export const EXTRA_FILTER_CENTS: ByMerv = { 8: 1200, 11: 1400, 13: 1600 };
/** Charged once per home, with the first visit on any home plan. */
export const SETUP_FEE_CENTS = 4900;
/** Specialty filters cost more, added per filter each time one is installed. */
export const CARBON_CENTS = 800;
/** MERV 14, added per filter to the MERV 13 price. */
export const MERV_14_CENTS = 400;
/** Smoke detector batteries: added once to a home visit when the customer asks, batteries included. */
export const SMOKE_BATTERY_CENTS = 4900;
/**
 * Off until we hold the Ohio State Fire Marshal certificates for testing household fire warning equipment
 * (Ohio Revised Code 3737.65, Ohio Fire Code 918) and have the insurance in writing. Turning it on shows the
 * price on the pricing page. Like the setup fee, it isn't stored or charged yet.
 */
export const SMOKE_BATTERY_OFFERED: boolean = false;

/** Thicker filters cost more, added per filter each time one is replaced. */
export function thicknessCents(depthIn: number) {
  if (depthIn <= 1) return 0;
  if (depthIn <= 2) return 600;
  if (depthIn <= 4) return 1700;
  return 4700;
}

/** Water, refrigerator and other filters are added to a visit at 15% below the catalog price. */
const ADD_ON_DISCOUNT = 0.15;
export const addOnCents = (i: Pick<VisitItem, "unitPriceCents" | "quantity">) =>
  Math.round(i.unitPriceCents * (1 - ADD_ON_DISCOUNT)) * i.quantity;

/** The price row for a rating: MERV 9 to 12 is the middle one. */
export const mervTier = (merv: number): Merv => (merv <= 8 ? 8 : merv <= 12 ? 11 : 13);

export type VisitItem = {
  quantity: number;
  unitPriceCents: number;
  /** Air filters only. */
  merv?: number | null;
  depthIn?: number | null;
};

const airCount = (items: readonly VisitItem[]) => items.reduce((n, i) => n + (i.merv != null ? i.quantity : 0), 0);
/** Whether a visit is small enough to be billed as Essential. */
const isBase = (items: readonly VisitItem[], planId: PlanId) => planId === "good" && airCount(items) <= 1;

/** The plan name customers see for everything on one visit. */
export const visitName = (items: readonly VisitItem[], planId: PlanId) =>
  isBase(items, planId) ? "Essential" : planById(planId).name;

/**
 * One Essential, Signature or Reserve visit. The highest-rated air filters are the included ones.
 * Water, refrigerator and other filters are added per filter.
 */
export function visitCharge(items: readonly VisitItem[], planId: VisitPlanId) {
  const air = items
    .filter((i) => i.merv != null)
    .map((i) => ({ tier: mervTier(i.merv!), quantity: i.quantity, thick: thicknessCents(i.depthIn ?? 1) }))
    .sort((a, b) => b.tier - a.tier);
  let covered = INCLUDED_FILTERS[planId];
  let extrasCents = 0;
  for (const a of air) {
    const inPlan = Math.min(covered, a.quantity);
    covered -= inPlan;
    extrasCents += (a.quantity - inPlan) * EXTRA_FILTER_CENTS[a.tier] + a.quantity * a.thick;
  }
  const otherCents = items.filter((i) => i.merv == null).reduce((n, i) => n + addOnCents(i), 0);
  const prices = isBase(items, planId) ? BASE_VISIT_CENTS : VISIT_PRICE_CENTS[planId];
  const visitCents = prices[air[0]?.tier ?? 8];
  return { visitCents, extrasCents, otherCents, totalCents: visitCents + extrasCents + otherCents };
}

/** What the catalog shows for one filter: a one-filter visit for air filters, or the amount added to a visit. */
export const installedCents = (v: { priceCents: number; merv: number | null; depthIn: number | null }) => {
  const item = { quantity: 1, unitPriceCents: v.priceCents, merv: v.merv, depthIn: v.depthIn };
  return v.merv == null ? addOnCents(item) : visitCharge([item], "good").totalCents;
};

/** Industrial visits, by how many air filters are replaced. Larger sites are quoted. */
export const INDUSTRIAL_TIERS = [
  { name: "Site 10", upTo: 10, visitCents: 27900 },
  { name: "Site 30", upTo: 30, visitCents: 64900 },
  { name: "Site 100", upTo: 100, visitCents: 185000 },
] as const;

/** Whether a site is small enough for a standard Industrial visit. Only air filters count. */
export const industrialFits = (items: readonly VisitItem[]) => airCount(items) <= INDUSTRIAL_SERVICE.maxFilters;

export function industrialVisitCharge(items: readonly VisitItem[]) {
  const count = airCount(items);
  const tier = INDUSTRIAL_TIERS.find((t) => count <= t.upTo) ?? INDUSTRIAL_TIERS[INDUSTRIAL_TIERS.length - 1];
  const otherCents = items.filter((i) => i.merv == null).reduce((n, i) => n + addOnCents(i), 0);
  return { visitCents: tier.visitCents, otherCents, totalCents: tier.visitCents + otherCents };
}

/** Everything due at one location on one day, whatever mix of plans it's on. Filters with no plan cost nothing. */
export function dayCharge(items: readonly (VisitItem & { plan: PlanId })[]) {
  const on = (id: PlanId) => items.filter((i) => i.plan === id);
  let total = 0;
  for (const id of ["good", "best"] as const) if (on(id).length) total += visitCharge(on(id), id).totalCents;
  if (on("industrial").length) total += industrialVisitCharge(on("industrial")).totalCents;
  return total;
}
