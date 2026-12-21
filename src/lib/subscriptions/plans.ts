// Service plans for filter subscriptions, from least to most hands-on.
// Pure data and arithmetic: the hub and home page show these, and the server
// will price deliveries with the same function once billing is live (step 4).
// Prices are proposals until supplier quotes and local labor costs are in.

export const PLAN_IDS = ["value", "good", "best", "industrial"] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export type Plan = {
  id: PlanId;
  name: string;
  /** How the filter reaches the customer, in their words. */
  method: string;
  summary: string;
  includes: string[];
  /** Discount off the one-time filter price. */
  discount: number;
  /** Charged once per visit, however many filters or subscriptions are due on it (see visitFees). */
  visitFeeCents: number;
  /** Filters per visit covered by the visit fee (hand replacement only). */
  includedUnits: number;
  /** Per filter above includedUnits (installation labor). */
  extraUnitCents: number;
  /** Needs a driver or technician, so only offered inside the service area. */
  inPerson: boolean;
};

/** The three plans a customer picks per filter, cheapest first. */
export const PLANS: readonly Plan[] = [
  {
    id: "value",
    name: "Value",
    method: "Shipped",
    summary: "We ship each filter a week before it's due. You swap it yourself.",
    includes: ["15% off every filter", "Free shipping", "Skip, move or pause any time"],
    discount: 0.15,
    visitFeeCents: 0,
    includedUnits: 0,
    extraUnitCents: 0,
    inPerson: false,
  },
  {
    id: "good",
    name: "Good",
    method: "Hand delivered",
    summary: "A Filtronix driver brings it to your door on a set day and takes the old filter away for recycling.",
    includes: ["Everything in Value", "Hand delivery on a day you choose", "Old filters taken for recycling"],
    discount: 0.15,
    visitFeeCents: 599,
    includedUnits: 0,
    extraUnitCents: 0,
    inPerson: true,
  },
  {
    id: "best",
    name: "Best",
    method: "Hand replaced",
    summary: "A technician brings the filter, installs it, checks the seals and housing, and takes the old one away.",
    includes: [
      "Everything in Good",
      "20% off every filter",
      "Installed by a technician",
      "Seal and housing check at each visit",
    ],
    discount: 0.2,
    visitFeeCents: 1999,
    includedUnits: 4,
    extraUnitCents: 250,
    inPerson: true,
  },
];

/**
 * Industrial service is a monthly contract per business site, not a per-filter
 * choice: while it's on, every filter at the site is on this plan.
 */
const INDUSTRIAL_PLAN: Plan = {
  id: "industrial",
  name: "Industrial service",
  method: "Site service",
  summary: "A technician replaces it on schedule with every other filter at this site.",
  includes: [],
  discount: 0.25,
  visitFeeCents: 0,
  includedUnits: 0,
  extraUnitCents: 0,
  inPerson: true,
};

export const INDUSTRIAL_SERVICE = {
  monthlyCents: 14900,
  /** Larger sites are quoted. */
  maxFilters: 150,
  includes: [
    "A technician replaces every filter at the site on schedule, in one visit where dates line up",
    "25% off every filter, with no visit or installation fees",
    "Kitchen hood grease filters swapped on your schedule",
    "Service log for each visit, for inspections and audits",
    "Next-business-day visit when something fails between visits",
  ],
} as const;

export const planById = (id: PlanId) => (id === "industrial" ? INDUSTRIAL_PLAN : PLANS.find((p) => p.id === id)!);
export const isPlanId = (v: unknown): v is PlanId => (PLAN_IDS as readonly unknown[]).includes(v);

export type PlanContext = {
  /** The location is inside the hand delivery and replacement area. */
  handService: boolean;
  /** The location has an Industrial service contract. */
  industrial?: boolean;
};

/**
 * Whether a filter at a location may use a plan. Industrial sites use only the
 * industrial plan; elsewhere in-person plans need the service area.
 */
export function planAllowed(id: PlanId, ctx: PlanContext) {
  if (ctx.industrial) return id === "industrial";
  if (id === "industrial") return false;
  return ctx.handService || !planById(id).inPerson;
}

/** Industrial service can be added to business locations inside the service area. */
export const industrialServiceAvailable = (loc: { kind: "home" | "business"; handService: boolean }) =>
  loc.kind === "business" && loc.handService;

export type Charge = { filtersCents: number; serviceCents: number; totalCents: number };

/** Filters past the ones the visit fee covers, out of `units` on one visit. */
const extraUnits = (plan: Plan, units: number) =>
  plan.includedUnits > 0 ? Math.max(0, units - plan.includedUnits) : 0;

/**
 * Visit and installation fees for everything due at one location on one day,
 * item by item. The visit is charged once, at the highest fee among its plans
 * (a technician who comes for a Best filter hands over the Good ones too), on
 * the first item with that plan. The filters the fee covers are counted across
 * the whole visit, not per item.
 */
export function visitFees(items: readonly { plan: PlanId | null; quantity: number }[]): number[] {
  const plans = items.map((it) => it.plan && planById(it.plan));
  const visitFee = Math.max(0, ...plans.map((p) => p?.visitFeeCents ?? 0));
  const chargedTo = plans.findIndex((p) => p?.visitFeeCents === visitFee);
  const unitsSoFar = new Map<PlanId, number>();
  return items.map((it, i) => {
    const plan = plans[i];
    if (!plan) return 0;
    const before = unitsSoFar.get(plan.id) ?? 0;
    const after = before + it.quantity;
    unitsSoFar.set(plan.id, after);
    const installation = (extraUnits(plan, after) - extraUnits(plan, before)) * plan.extraUnitCents;
    return (i === chargedTo ? visitFee : 0) + installation;
  });
}

/** What one delivery of `quantity` filters costs on a plan when nothing else comes with it. */
export function deliveryCharge(unitPriceCents: number, quantity: number, planId: PlanId): Charge {
  const filtersCents = Math.round(unitPriceCents * (1 - planById(planId).discount)) * quantity;
  const [serviceCents] = visitFees([{ plan: planId, quantity }]);
  return { filtersCents, serviceCents, totalCents: filtersCents + serviceCents };
}

/** What everything on one visit costs: each filter at its plan's price, plus the visit's fees. */
export function visitCharge(filters: readonly { unitPriceCents: number; quantity: number; plan: PlanId }[]): Charge {
  const filtersCents = filters.reduce(
    (n, f) => n + deliveryCharge(f.unitPriceCents, f.quantity, f.plan).filtersCents,
    0,
  );
  const serviceCents = visitFees(filters).reduce((n, fee) => n + fee, 0);
  return { filtersCents, serviceCents, totalCents: filtersCents + serviceCents };
}
