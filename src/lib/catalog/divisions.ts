// The three divisions the store is organized around, and the catalog
// categories in each. Shared by the storefront, navigation and search.

export const DIVISION_IDS = ["air", "water", "industrial"] as const;
export type DivisionId = (typeof DIVISION_IDS)[number];

export const CATEGORY_IDS = [
  "AIR",
  "PURIFIER",
  "FRIDGE",
  "CARTRIDGE",
  "RO",
  "SHOWER",
  "PITCHER",
  "FOODSERVICE",
  "HYDRAULIC",
  "LUBE_OIL",
  "DUST_COLLECTION",
] as const;
export type CategoryId = (typeof CATEGORY_IDS)[number];

export type CategoryInfo = {
  id: CategoryId;
  /** Anchor on the division page. */
  anchor: string;
  name: string;
  blurb: string;
  /** Default "where it's installed" for a subscription started at checkout. */
  installedIn: string;
};

export type DivisionInfo = {
  id: DivisionId;
  name: string;
  summary: string;
  intro: string;
  categories: CategoryInfo[];
};

export const DIVISIONS: readonly DivisionInfo[] = [
  {
    id: "air",
    name: "Air",
    summary: "HVAC, furnace and commercial air",
    intro:
      "Pleated furnace and AC filters in 57 nominal sizes, 1 to 5 inches deep, for homes, rooftop units and air handlers, plus replacement sets for room air purifiers.",
    categories: [
      {
        id: "AIR",
        anchor: "hvac",
        name: "Furnace, AC and commercial HVAC filters",
        blurb: "Choose the MERV rating, then your size. The size is printed on the frame of the filter you have now.",
        installedIn: "Furnace or AC",
      },
      {
        id: "PURIFIER",
        anchor: "purifier",
        name: "Air purifier filters",
        blurb: "HEPA and carbon replacement sets for the most common room purifiers.",
        installedIn: "Air purifier",
      },
    ],
  },
  {
    id: "water",
    name: "Water",
    summary: "Residential, commercial and food service",
    intro:
      "Refrigerator filters by part number, whole-house sediment and carbon cartridges, reverse osmosis kits, and the cartridges commercial kitchens run on.",
    categories: [
      {
        id: "FRIDGE",
        anchor: "fridge",
        name: "Refrigerator water filters",
        blurb: "Compatible replacements listed by the part number on your current filter.",
        installedIn: "Refrigerator",
      },
      {
        id: "CARTRIDGE",
        anchor: "whole-house",
        name: "Whole-house and under-sink cartridges",
        blurb: "Sediment, carbon and iron cartridges in standard 10 and 20 inch and Big Blue housings.",
        installedIn: "Filter housing",
      },
      {
        id: "RO",
        anchor: "reverse-osmosis",
        name: "Reverse osmosis",
        blurb: "Yearly replacement kits, membranes and post-filters for standard under-sink RO systems.",
        installedIn: "Reverse osmosis system",
      },
      {
        id: "SHOWER",
        anchor: "shower",
        name: "Shower filters",
        blurb: "Replacement cartridges for inline and showerhead filters.",
        installedIn: "Shower",
      },
      {
        id: "PITCHER",
        anchor: "pitcher",
        name: "Pitcher filters",
        blurb: "Compatible pitcher and dispenser filters, sold in 3-packs.",
        installedIn: "Pitcher",
      },
      {
        id: "FOODSERVICE",
        anchor: "foodservice",
        name: "Commercial food service",
        blurb: "Ice machine, coffee and steam oven cartridges, and stainless hood grease filters.",
        installedIn: "Kitchen equipment",
      },
    ],
  },
  {
    id: "industrial",
    name: "Industrial",
    summary: "Hydraulic, oil and dust collection",
    intro:
      "A starter range of the standard sizes plants run most. For a part we don't list yet, search its number or send it with your Industrial service enquiry.",
    categories: [
      {
        id: "HYDRAULIC",
        anchor: "hydraulic",
        name: "Hydraulic filters",
        blurb: "Spin-on elements for power units, presses and mobile equipment.",
        installedIn: "Hydraulic system",
      },
      {
        id: "LUBE_OIL",
        anchor: "oil",
        name: "Lube and compressor oil filters",
        blurb: "Spin-on oil filters for compressors, generators and engines.",
        installedIn: "Compressor or engine",
      },
      {
        id: "DUST_COLLECTION",
        anchor: "dust",
        name: "Dust collection",
        blurb: "Pleated cartridges and polyester felt bags for dust collectors.",
        installedIn: "Dust collector",
      },
    ],
  },
];

export const isDivisionId = (v: string): v is DivisionId => (DIVISION_IDS as readonly string[]).includes(v);
export const divisionById = (id: DivisionId) => DIVISIONS.find((d) => d.id === id)!;

const BY_CATEGORY = new Map(
  DIVISIONS.flatMap((d) => d.categories.map((c) => [c.id, { division: d, category: c }] as const)),
);

/** The division and category entry a catalog category belongs to. */
export function placeCategory(id: string) {
  return BY_CATEGORY.get(id as CategoryId);
}
