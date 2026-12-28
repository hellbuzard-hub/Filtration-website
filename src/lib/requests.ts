// The choices on the service request form, with their labels. Pure data: safe in client code.
// FACILITY_TYPES, RESPONSE_LEVELS and FLOW_UNITS ids match the enums in prisma/schema.prisma.

import { SERVICE_GROUPS } from "@/lib/services";

type Option = { readonly id: string; readonly label: string; readonly hint?: string };

export const FACILITY_TYPES = [
  { id: "HOME", label: "Home" },
  { id: "SHORT_TERM_RENTAL", label: "Short-term rental" },
  { id: "HOTEL", label: "Hotel or inn" },
  { id: "RESTAURANT", label: "Restaurant or cafe" },
  { id: "EVENT_VENUE", label: "Event venue" },
  { id: "APARTMENTS", label: "Apartment building" },
  { id: "OFFICE", label: "Office" },
  { id: "PLANT", label: "Plant or warehouse" },
  { id: "OTHER", label: "Something else" },
] as const satisfies readonly Option[];

const BY_CONSULTATION = "For business sites, by consultation. We only agree to a response time we can keep.";
const NOT_YET = "Not offered yet. Tell us if you need it, and we say what we can do.";

export const RESPONSE_LEVELS = [
  { id: "SCHEDULED", label: "Scheduled visits are enough" },
  { id: "NEXT_BUSINESS_DAY", label: "Next business day for urgent visits", hint: BY_CONSULTATION },
  { id: "WITHIN_24_HOURS", label: "Within 24 hours", hint: NOT_YET },
  { id: "WITHIN_4_HOURS", label: "Within 4 hours", hint: NOT_YET },
] as const satisfies readonly Option[];

const PLANNED = "Planned, not started yet.";

/** Always on the form. */
export const COMMON_SERVICES: readonly Option[] = [
  { id: "scheduled-filters", label: "Scheduled filter service" },
  {
    id: "paid-trial",
    label: "Paid trial for a hotel or building",
    hint: "5 to 10 easy-to-reach units at one property, at a price agreed first.",
  },
  { id: "filter-watch", label: "Filter Watch sensors", hint: PLANNED },
  { id: "water-filters", label: "Water filters" },
  { id: "hospitality", label: "Hotel and restaurant services" },
  { id: "other", label: "Something else" },
];

/** Everything that can be asked for. A service from /services joins the form when its link was followed. */
export const REQUEST_SERVICES: readonly Option[] = [
  ...SERVICE_GROUPS.flatMap((g) =>
    g.services.map((s) => ({ id: s.id, label: s.name, ...(s.offer === "planned" && { hint: PLANNED }) })),
  ),
  ...COMMON_SERVICES,
];

export const FLOW_UNITS = [
  { id: "CFM", label: "CFM (air)" },
  { id: "GPM", label: "GPM (water)" },
] as const satisfies readonly Option[];

/** The label for an id, or the id itself when it has since left the list. */
const labelIn = (options: readonly Option[]) => (id: string) => options.find((o) => o.id === id)?.label ?? id;

export const facilityTypeLabel = labelIn(FACILITY_TYPES);
export const responseLevelLabel = labelIn(RESPONSE_LEVELS);
export const requestServiceLabel = labelIn(REQUEST_SERVICES);
export const flowUnitLabel = labelIn(FLOW_UNITS);
