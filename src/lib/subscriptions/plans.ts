// Service plans for filter subscriptions, from least to most hands-on.
// Pure data: the hub and home page show these. Visit prices are in visits.ts.
// The ids are stored in the database and predate the current names: "value" is
// left from when we shipped filters and now means no plan chosen, "good" is
// shown as Essential (one filter a visit) or Signature (two or more) and "best" as
// Reserve.
// Keep them stable.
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
};

/** The plans a customer picks per filter, cheapest first. */
export const PLANS: readonly Plan[] = [
  {
    id: "good",
    name: "Signature",
    method: "We replace it",
    summary:
      "We bring your filters, install them and take the old ones away. A visit with fewer than two air filters is billed at the lower Essential price.",
    includes: [
      "Up to two 1-inch air filters each visit",
      "MERV 8, 11 or 13, your choice",
      "Installed for you, old filters taken away",
      "An email before each visit to confirm the day",
    ],
  },
  {
    id: "best",
    name: "Reserve",
    method: "We replace it",
    summary: "For homes with three or four filters. Everything in Signature, with first pick of visit dates.",
    includes: [
      "Up to four 1-inch air filters each visit",
      "MERV 8, 11 or 13, your choice",
      "First pick of visit dates",
      "One spare filter a year",
      "A record of every filter we change",
    ],
  },
];

/** A filter with no visit plan: nothing is scheduled or charged until the customer picks one. */
const NO_PLAN: Plan = {
  id: "value",
  name: "No plan",
  method: "",
  summary: "Nothing is scheduled or charged for this filter until you choose a plan.",
  includes: [],
};

/**
 * Industrial service is an agreement per business site, not a per-filter
 * choice: while it's on, every filter at the site is on this plan.
 */
const INDUSTRIAL_PLAN: Plan = {
  id: "industrial",
  name: "Industrial service",
  method: "Site service",
  summary: "We replace it on schedule with every other filter at this site.",
  includes: [],
};

export const INDUSTRIAL_SERVICE = {
  /** Air filters per visit. Larger sites are quoted. */
  maxFilters: 100,
  includes: [
    "Up to 2-inch MERV 8 air filters and the labor to replace them",
    "One visit every three months, billed after the work is done",
    "Water, kitchen and other filters replaced on the same visit, priced per filter. For water filters we confirm your county's rules first",
    "A written service log of each visit, for your records",
    "Filters we can reach from indoors or from the ground. Rooftop units stay with your heating and cooling company",
  ],
} as const;

export const planById = (id: PlanId) =>
  id === "industrial" ? INDUSTRIAL_PLAN : (PLANS.find((p) => p.id === id) ?? NO_PLAN);
export const isPlanId = (v: unknown): v is PlanId => (PLAN_IDS as readonly unknown[]).includes(v);

export type PlanContext = {
  /** The location is inside the hand delivery and replacement area. */
  handService: boolean;
  /** The location has an Industrial service contract. */
  industrial?: boolean;
};

/**
 * Whether a filter at a location may use a plan. Industrial sites use only the
 * industrial plan; elsewhere every plan is a visit, so it needs the service area.
 * Nobody can choose "value", which means no plan.
 */
export function planAllowed(id: PlanId, ctx: PlanContext) {
  if (ctx.industrial) return id === "industrial";
  return ctx.handService && (id === "good" || id === "best");
}

/** Industrial service can be added to business locations inside the service area. */
export const industrialServiceAvailable = (loc: { kind: "home" | "business"; handService: boolean }) =>
  loc.kind === "business" && loc.handService;
