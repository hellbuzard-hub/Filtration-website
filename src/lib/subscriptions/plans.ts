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
  /** Charged once per delivery, whatever the quantity. */
  visitFeeCents: number;
  /** Filters per delivery covered by the visit fee (hand replacement only). */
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
    summary: "A PureFlow driver brings it to your door on a set day and takes the old filter away for recycling.",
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
export const INDUSTRIAL_PLAN: Plan = {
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

/** What one delivery of `quantity` filters costs on a plan. */
export function deliveryCharge(unitPriceCents: number, quantity: number, planId: PlanId): Charge {
  const plan = planById(planId);
  const filtersCents = Math.round(unitPriceCents * (1 - plan.discount)) * quantity;
  const extraUnits = plan.includedUnits > 0 ? Math.max(0, quantity - plan.includedUnits) : 0;
  const serviceCents = plan.visitFeeCents + extraUnits * plan.extraUnitCents;
  return { filtersCents, serviceCents, totalCents: filtersCents + serviceCents };
}
