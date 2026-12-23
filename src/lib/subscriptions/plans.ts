// Service plans for filter subscriptions, from least to most hands-on.
// Pure data: the hub and home page show these. Visit prices are in visits.ts.
// The ids are stored in the database and predate the current names: "value" is
// shown as Shipped, "good" as Base (one filter a visit) or Value (two or more)
// and "best" as Best. Keep them stable.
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
  /** Needs a driver or technician, so only offered inside the service area. */
  inPerson: boolean;
};

/** The three plans a customer picks per filter, cheapest first. */
export const PLANS: readonly Plan[] = [
  {
    id: "value",
    name: "Shipped",
    method: "You swap it",
    summary: "We ship each filter a week before it's due. You swap it yourself.",
    includes: ["15% below the one-time price", "Shipping included", "Skip, move or pause any time"],
    discount: 0.15,
    inPerson: false,
  },
  {
    id: "good",
    name: "Value",
    method: "We replace it",
    summary:
      "We bring your filters, install them and take the old ones away. A visit with fewer than two air filters is billed at the lower Base price.",
    includes: [
      "Up to two 1-inch air filters each visit",
      "MERV 8, 11 or 13, your choice",
      "Installed for you, old filters taken away",
      "A reminder before each visit",
    ],
    discount: 0,
    inPerson: true,
  },
  {
    id: "best",
    name: "Best",
    method: "We replace it",
    summary: "For homes with three or four filters. Everything in Value, with priority scheduling.",
    includes: [
      "Up to four 1-inch air filters each visit",
      "MERV 8, 11 or 13, your choice",
      "Priority scheduling",
      "One spare filter a year",
      "A record of every filter we change",
    ],
    discount: 0,
    inPerson: true,
  },
];

/**
 * Industrial service is an agreement per business site, not a per-filter
 * choice: while it's on, every filter at the site is on this plan.
 */
const INDUSTRIAL_PLAN: Plan = {
  id: "industrial",
  name: "Industrial service",
  method: "Site service",
  summary: "A technician replaces it on schedule with every other filter at this site.",
  includes: [],
  discount: 0.15,
  inPerson: true,
};

export const INDUSTRIAL_SERVICE = {
  /** Air filters per visit. Larger sites are quoted. */
  maxFilters: 100,
  includes: [
    "Up to 2-inch MERV 8 air filters and the labor to replace them",
    "One visit every three months, billed after the work is done",
    "Water, kitchen and other filters replaced on the same visit, priced per filter",
    "Service log for each visit, for inspections and audits",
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

export type Charge = { filtersCents: number; totalCents: number };

/** What `quantity` filters cost at a plan's per-filter price. Visit prices are in visits.ts. */
export function deliveryCharge(unitPriceCents: number, quantity: number, planId: PlanId): Charge {
  const plan = planById(planId);
  const filtersCents = Math.round(unitPriceCents * (1 - plan.discount)) * quantity;
  return { filtersCents, totalCents: filtersCents };
}
