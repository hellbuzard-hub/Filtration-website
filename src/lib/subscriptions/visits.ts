// Prices for home and industrial visits. Pure data and arithmetic, shared by
// the home page, the hub and the server. A visit is priced as a whole, so two
// filters replaced on the same day are one visit, not two.
// Prices are proposals until supplier quotes are in.
import { deliveryCharge, type PlanId } from "./plans";

export const MERV_RATINGS = [8, 11, 13] as const;
export type Merv = (typeof MERV_RATINGS)[number];
type ByMerv = Record<Merv, number>;

export type VisitPlanId = "good" | "best";

/** What one visit costs, filters included, by the highest MERV rating in it. */
export const VISIT_PRICE_CENTS: Record<VisitPlanId, ByMerv> = {
  good: { 8: 6500, 11: 6900, 13: 7500 },
  best: { 8: 9900, 11: 10500, 13: 11500 },
};
/** 1-inch air filters covered by the visit price. */
export const INCLUDED_FILTERS: Record<VisitPlanId, number> = { good: 2, best: 4 };
/** Each 1-inch air filter beyond the included ones, by its own rating. */
export const EXTRA_FILTER_CENTS: ByMerv = { 8: 1200, 11: 1400, 13: 1600 };
/** Charged once per home, with the first Value or Best visit. */
export const SETUP_FEE_CENTS = 4900;
/** Twelve 1-inch filters shipped once a year. */
export const BASE_BOX_CENTS: ByMerv = { 8: 10900, 11: 12900, 13: 14900 };
/** Added to a Base box for the largest sizes, which cost us much more to buy and ship. */
export const BASE_LARGE_SIZE_CENTS = 4500;
/** Specialty filters cost more, added per filter each time one is installed. */
export const CARBON_CENTS = 800;
/** MERV 14, added per filter to the MERV 13 price. */
export const MERV_14_CENTS = 400;

/** Thicker filters cost more, added per filter each time one is replaced. */
export function thicknessCents(depthIn: number) {
  if (depthIn <= 1) return 0;
  if (depthIn <= 2) return 600;
  if (depthIn <= 4) return 1700;
  return 4700;
}

/** The price row for a rating: MERV 9 to 12 is the middle one. */
export const mervTier = (merv: number): Merv => (merv <= 8 ? 8 : merv <= 12 ? 11 : 13);

export type VisitItem = {
  quantity: number;
  unitPriceCents: number;
  /** Air filters only. */
  merv?: number | null;
  depthIn?: number | null;
};

/**
 * One Value or Best visit. The highest-rated air filters are the included ones.
 * Water, refrigerator and other filters are added at their subscription price.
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
  const otherCents = items
    .filter((i) => i.merv == null)
    .reduce((n, i) => n + deliveryCharge(i.unitPriceCents, i.quantity, "value").totalCents, 0);
  const visitCents = VISIT_PRICE_CENTS[planId][air[0]?.tier ?? 8];
  return { visitCents, extrasCents, otherCents, totalCents: visitCents + extrasCents + otherCents };
}

/** Industrial visits, by how many air filters are replaced. Larger sites are quoted. */
export const INDUSTRIAL_TIERS = [
  { name: "Small", upTo: 10, visitCents: 27900 },
  { name: "Medium", upTo: 30, visitCents: 64900 },
  { name: "Large", upTo: 100, visitCents: 185000 },
] as const;

export function industrialVisitCharge(items: readonly VisitItem[]) {
  const count = items.reduce((n, i) => n + (i.merv != null ? i.quantity : 0), 0);
  const tier = INDUSTRIAL_TIERS.find((t) => count <= t.upTo) ?? INDUSTRIAL_TIERS[INDUSTRIAL_TIERS.length - 1];
  const otherCents = items
    .filter((i) => i.merv == null)
    .reduce((n, i) => n + deliveryCharge(i.unitPriceCents, i.quantity, "industrial").totalCents, 0);
  return { visitCents: tier.visitCents, otherCents, totalCents: tier.visitCents + otherCents };
}

/** Everything due at one location on one day, whatever mix of plans it's on. */
export function dayCharge(items: readonly (VisitItem & { plan: PlanId })[]) {
  const on = (id: PlanId) => items.filter((i) => i.plan === id);
  let total = on("value").reduce((n, i) => n + deliveryCharge(i.unitPriceCents, i.quantity, "value").totalCents, 0);
  for (const id of ["good", "best"] as const) if (on(id).length) total += visitCharge(on(id), id).totalCents;
  if (on("industrial").length) total += industrialVisitCharge(on("industrial")).totalCents;
  return total;
}
