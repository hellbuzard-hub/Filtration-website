// The launch catalog for the Air, Water and Industrial divisions, from docs/suppliers-and-sizes.md.
// Seeded with `npm run db:seed` (idempotent: upserts by product slug and SKU).
//
// Prices are proposed, in cents. Air filters are priced by the visit instead, and other
// filters added to a visit cost 15% less than this (src/lib/subscriptions/visits.ts).
// Costs are left empty until suppliers quote.
// Cross-reference part numbers are the commonly published ones and must be
// checked against the chosen supplier's compatibility chart before launch.

import type { CartridgeFormat, Category } from "../../src/generated/prisma/enums";
import { airSku } from "../../src/lib/catalog/sku";

export type VariantSeed = {
  sku: string;
  name: string;
  priceCents: number;
  packSize?: number;
  widthIn?: number;
  heightIn?: number;
  depthIn?: number;
  merv?: number;
  format?: CartridgeFormat;
  micron?: number;
  gpd?: number;
  supplier?: string; // Supplier slug
};

export type ProductSeed = {
  slug: string;
  name: string;
  category: Category;
  description: string;
  ratedDays: number;
  partNumbers?: string[];
  fits?: string[];
  variants: VariantSeed[];
};

export type SupplierSeed = {
  slug: string;
  name: string;
  categories: Category[];
  website: string;
  dropShip: boolean;
  terms: string;
  notes?: string;
};

// ─────────────────────────── Suppliers ───────────────────────────

export const suppliers: SupplierSeed[] = [
  {
    slug: "nordic-pure",
    name: "Nordic Pure",
    categories: ["AIR"],
    website: "https://www.nordicpure.com/wholesale-program/",
    dropShip: false,
    terms: "Wholesale program for ecommerce retailers with volume discounts. Drop-ship to be confirmed.",
    notes: "Primary for air filters. Ask for the price list by size and MERV, odd sizes and lead times.",
  },
  {
    slug: "filtertime",
    name: "FilterTime",
    categories: ["AIR"],
    website: "https://www.filtertime.com/partner-programs/hvac-partners",
    dropShip: true,
    terms: "Drop shipping and autoship, MERV 8, 11 and 13, no contract.",
    notes: "Backup air filter source.",
  },
  {
    slug: "factory-direct-filters",
    name: "Factory Direct Filters",
    categories: ["AIR"],
    website: "https://www.factorydirectfilters.com/pages/wholesale",
    dropShip: false,
    terms: "Wholesale for resellers, MERV 6 to 13, carbon and custom sizes.",
    notes: "Second source and odd sizes.",
  },
  {
    slug: "waterdrop",
    name: "Waterdrop",
    categories: ["FRIDGE", "RO", "CARTRIDGE"],
    website: "https://waterdropbusiness.com/pages/dropship",
    dropShip: true,
    terms:
      "Drop-ship with no minimum order, about 50% off retail. Distributor program: $10,000 first order, $20,000 after.",
    notes: "Primary for water. Start on drop-ship.",
  },
  {
    slug: "us-water-filter-store",
    name: "US Water Filter Store",
    categories: ["FRIDGE"],
    website: "https://www.uswaterfilterstore.com/refrigerator-water-filters/bulk-refrigerator-water-filters/",
    dropShip: false,
    terms: "Bulk pricing on request.",
    notes: "US second source for fridge filters.",
  },
  {
    slug: "everpure-distributor",
    name: "Pentair Everpure through a foodservice distributor",
    categories: ["FOODSERVICE"],
    website: "https://www.freshwatersystems.com/",
    dropShip: false,
    terms:
      "Genuine Everpure cartridges; dealer pricing by application. Retail is about $120 to $160 per i2000² cartridge.",
    notes:
      "Ask Fresh Water Systems, Ferguson or a local foodservice distributor for dealer terms. Hood filter and coffee cartridge sources still needed.",
  },
  {
    slug: "pentek-distributor",
    name: "Pentek through H2O Distributors",
    categories: ["CARTRIDGE", "RO"],
    website: "https://www.h2odistributors.com/",
    dropShip: false,
    terms: "Dealer terms by negotiation.",
    notes: "Name-brand cartridges and membranes for whole-house and RO.",
  },
];

// ─────────────────────────── Air filters ───────────────────────────

/** Nominal sizes, inches. 57 sizes; each is sold in MERV 8, 11 and 13. */
const AIR_SIZES: Record<1 | 2 | 4 | 5, [number, number][]> = {
  1: [
    [10, 10],
    [10, 20],
    [10, 24],
    [10, 30],
    [12, 12],
    [12, 20],
    [12, 24],
    [12, 25],
    [12, 30],
    [12, 36],
    [14, 14],
    [14, 20],
    [14, 24],
    [14, 25],
    [14, 30],
    [15, 20],
    [15, 25],
    [16, 16],
    [16, 20],
    [16, 24],
    [16, 25],
    [16, 30],
    [18, 18],
    [18, 20],
    [18, 24],
    [18, 25],
    [18, 30],
    [20, 20],
    [20, 24],
    [20, 25],
    [20, 30],
    [22, 22],
    [24, 24],
    [24, 30],
    [25, 25],
  ],
  2: [
    [12, 24],
    [14, 20],
    [14, 24],
    [14, 25],
    [16, 20],
    [16, 24],
    [16, 25],
    [18, 24],
    [20, 20],
    [20, 24],
    [20, 25],
    [24, 24],
  ],
  4: [
    [12, 24],
    [14, 25],
    [16, 20],
    [16, 25],
    [20, 20],
    [20, 24],
    [20, 25],
    [24, 24],
  ],
  5: [
    [16, 25],
    [20, 25],
  ],
};

/** One-time price by depth and MERV, cents. 2 in is about 40% over 1 in. */
const AIR_PRICE: Record<1 | 2 | 4 | 5, Record<8 | 11 | 13, number>> = {
  1: { 8: 899, 11: 1099, 13: 1499 },
  2: { 8: 1299, 11: 1549, 13: 2099 },
  4: { 8: 2599, 11: 2999, 13: 3499 },
  5: { 8: 3499, 11: 3999, 13: 4599 },
};
/** Large faces (over 600 sq in) use more media. */
const LARGE_FACE_SURCHARGE = 200;

const MERV_COPY: Record<8 | 11 | 13, { name: string; description: string; ratedDays: number }> = {
  8: {
    name: "Pleated air filter, MERV 8",
    description: "Captures dust, lint and pollen. The standard choice for most homes.",
    ratedDays: 90,
  },
  11: {
    name: "Pleated air filter, MERV 11",
    description: "Adds pet dander and fine dust. A good fit for homes with pets or allergies.",
    ratedDays: 90,
  },
  13: {
    name: "Pleated air filter, MERV 13",
    description:
      "Captures smoke particles and most bacteria-sized particles. Check that your system can take a MERV 13 filter.",
    ratedDays: 90,
  },
};

const airProducts: ProductSeed[] = ([8, 11, 13] as const).map((merv) => ({
  slug: `pleated-air-filter-merv-${merv}`,
  name: MERV_COPY[merv].name,
  category: "AIR",
  description: `${MERV_COPY[merv].description} Sizes are nominal, as printed on the frame of your current filter.`,
  ratedDays: MERV_COPY[merv].ratedDays,
  variants: ([1, 2, 4, 5] as const).flatMap((d) =>
    AIR_SIZES[d].map(([w, h]) => ({
      sku: airSku(w, h, d, merv),
      name: `${w} × ${h} × ${d}`,
      priceCents: AIR_PRICE[d][merv] + (w * h > 600 ? LARGE_FACE_SURCHARGE : 0),
      widthIn: w,
      heightIn: h,
      depthIn: d,
      merv,
      supplier: "nordic-pure",
    })),
  ),
}));

// ─────────────────────────── Refrigerator filters ───────────────────────────

const fridge = (slug: string, brand: string, part: string, partNumbers: string[], fits: string[]): ProductSeed => ({
  slug,
  name: `Refrigerator water filter, replaces ${brand} ${part}`,
  category: "FRIDGE",
  description: `Compatible replacement for ${brand} ${part}. Reduces chlorine taste and odor. Replace every 6 months or at the fridge's filter light.`,
  ratedDays: 180,
  partNumbers,
  fits,
  variants: [
    {
      sku: `PF-RF-${part.replace(/[^A-Z0-9]/gi, "").toUpperCase()}`,
      name: "Compatible, single",
      priceCents: 1999,
      supplier: "waterdrop",
    },
  ],
});

const fridgeProducts: ProductSeed[] = [
  fridge(
    "fridge-filter-edr1rxd1",
    "Whirlpool",
    "EDR1RXD1",
    ["EDR1RXD1", "W10295370A", "W10295370", "P4RFWB"],
    ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 1)"],
  ),
  fridge(
    "fridge-filter-edr2rxd1",
    "Whirlpool",
    "EDR2RXD1",
    ["EDR2RXD1", "W10413645A"],
    ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 2)"],
  ),
  fridge(
    "fridge-filter-edr3rxd1",
    "Whirlpool",
    "EDR3RXD1",
    ["EDR3RXD1", "4396710", "4396508"],
    ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 3)"],
  ),
  fridge(
    "fridge-filter-edr4rxd1",
    "Whirlpool",
    "EDR4RXD1",
    ["EDR4RXD1", "UKF8001", "4396395"],
    ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 4)"],
  ),
  fridge(
    "fridge-filter-edr5rxd1",
    "Whirlpool",
    "EDR5RXD1",
    ["EDR5RXD1"],
    ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 5)"],
  ),
  fridge("fridge-filter-ge-mwf", "GE", "MWF", ["MWF", "MWFP", "MWFA", "GWF"], ["GE side-by-side refrigerators"]),
  fridge("fridge-filter-ge-xwf", "GE", "XWF", ["XWF"], ["GE refrigerators"]),
  fridge("fridge-filter-ge-xwfe", "GE", "XWFE", ["XWFE"], ["GE French-door refrigerators"]),
  fridge("fridge-filter-ge-rpwfe", "GE", "RPWFE", ["RPWFE"], ["GE French-door refrigerators"]),
  fridge(
    "fridge-filter-samsung-da29-00020b",
    "Samsung",
    "DA29-00020B",
    ["DA29-00020B", "DA29-00020A", "HAF-CIN"],
    ["Samsung French-door refrigerators"],
  ),
  fridge(
    "fridge-filter-samsung-da97-08006a",
    "Samsung",
    "DA97-08006A",
    ["DA97-08006A", "HAF-QIN"],
    ["Samsung refrigerators"],
  ),
  fridge(
    "fridge-filter-samsung-da29-00003g",
    "Samsung",
    "DA29-00003G",
    ["DA29-00003G", "DA29-00003B", "HAFCU1"],
    ["Samsung side-by-side refrigerators"],
  ),
  fridge("fridge-filter-lg-lt700p", "LG", "LT700P", ["LT700P", "ADQ36006101"], ["LG French-door refrigerators"]),
  fridge("fridge-filter-lg-lt800p", "LG", "LT800P", ["LT800P", "ADQ73613401"], ["LG refrigerators"]),
  fridge("fridge-filter-lg-lt1000p", "LG", "LT1000P", ["LT1000P", "ADQ747935"], ["LG refrigerators"]),
  fridge(
    "fridge-filter-frigidaire-eptwfu01",
    "Frigidaire",
    "EPTWFU01",
    ["EPTWFU01"],
    ["Frigidaire and Electrolux (PureSource Ultra II)"],
  ),
  fridge(
    "fridge-filter-frigidaire-ultrawf",
    "Frigidaire",
    "ULTRAWF",
    ["ULTRAWF"],
    ["Frigidaire and Electrolux (PureSource Ultra)"],
  ),
  fridge("fridge-filter-frigidaire-wf3cb", "Frigidaire", "WF3CB", ["WF3CB"], ["Frigidaire (PureSource 3)"]),
  fridge(
    "fridge-filter-frigidaire-fppwfu01",
    "Frigidaire",
    "FPPWFU01",
    ["FPPWFU01"],
    ["Frigidaire Professional (PurePour)"],
  ),
  fridge("fridge-filter-ge-mswf", "GE", "MSWF", ["MSWF"], ["GE side-by-side and bottom-freezer refrigerators"]),
  fridge(
    "fridge-filter-samsung-da29-10105j",
    "Samsung",
    "DA29-10105J",
    ["DA29-10105J", "HAF-HIN"],
    ["Samsung refrigerators with an internal filter"],
  ),
  fridge("fridge-filter-lg-lt500p", "LG", "LT500P", ["LT500P", "ADQ72910911"], ["LG refrigerators"]),
  fridge("fridge-filter-lg-lt600p", "LG", "LT600P", ["LT600P", "5231JA2006A"], ["LG side-by-side refrigerators"]),
];

// ─────────────────────────── Cartridges ───────────────────────────

const FORMAT_NAME: Record<CartridgeFormat, string> = {
  STD_10: "10 × 2.5 in",
  STD_20: "20 × 2.5 in",
  BB_10: "10 × 4.5 in Big Blue",
  BB_20: "20 × 4.5 in Big Blue",
};

const CARTRIDGE_KIND: Record<string, string> = { PLT: "pleated", SW: "string-wound", GAC: "granular carbon" };

const cart = (
  prefix: string,
  format: CartridgeFormat,
  priceCents: number,
  micron?: number,
  packSize = 1,
  supplier = "pentek-distributor",
): VariantSeed => ({
  sku: `PF-${prefix}-${format.replace("_", "")}${micron ? `-${micron}` : ""}${packSize > 1 ? `-P${packSize}` : ""}`,
  name: `${FORMAT_NAME[format]}${micron ? `, ${micron} µm` : ""}${CARTRIDGE_KIND[prefix] && !["SW"].includes(prefix) && format.startsWith("STD") ? `, ${CARTRIDGE_KIND[prefix]}` : ""}${packSize > 1 ? `, ${packSize}-pack` : ""}`,
  priceCents,
  packSize,
  format,
  micron,
  supplier,
});

const cartridgeProducts: ProductSeed[] = [
  // Whole-house lines: Big Blue housings (4.5 in wide) at the main water line.
  {
    slug: "whole-house-sediment-filter",
    name: "Whole-house sediment filter, spun polypropylene",
    category: "CARTRIDGE",
    description:
      "The first stage at the main water line. Traps sand, rust and silt before they reach fixtures and appliances. Lower micron catches finer particles but clogs sooner.",
    ratedDays: 90,
    variants: [
      cart("SED", "BB_10", 1699, 5),
      cart("SED", "BB_10", 1699, 20),
      cart("SED", "BB_20", 2499, 5),
      cart("SED", "BB_20", 2499, 20),
      cart("SED", "BB_20", 2499, 50),
    ],
  },
  {
    slug: "whole-house-sediment-filter-pleated",
    name: "Whole-house sediment filter, pleated and washable",
    category: "CARTRIDGE",
    description: "Rinse and reuse a few times before replacing. Good for wells with heavy sediment.",
    ratedDays: 180,
    variants: [cart("PLT", "BB_10", 2999, 20), cart("PLT", "BB_20", 3999, 20), cart("PLT", "BB_20", 3999, 50)],
  },
  {
    slug: "whole-house-sediment-filter-string-wound",
    name: "Whole-house sediment filter, string-wound",
    category: "CARTRIDGE",
    description: "Holds more dirt than spun polypropylene before it clogs. A good fit for high-sediment wells.",
    ratedDays: 90,
    variants: [cart("SW", "BB_10", 1899, 20), cart("SW", "BB_20", 2799, 20), cart("SW", "BB_20", 2799, 50)],
  },
  {
    slug: "whole-house-carbon-filter",
    name: "Whole-house carbon block filter",
    category: "CARTRIDGE",
    description: "Reduces chlorine taste and odor for the whole house. Put a sediment filter ahead of it.",
    ratedDays: 180,
    variants: [
      cart("CB", "BB_10", 3499, 5),
      cart("CB", "BB_10", 3499, 10),
      cart("CB", "BB_20", 5999, 5),
      cart("CB", "BB_20", 5999, 10),
    ],
  },
  {
    slug: "whole-house-catalytic-carbon-filter",
    name: "Whole-house catalytic carbon filter",
    category: "CARTRIDGE",
    description:
      "For city water treated with chloramine, which ordinary carbon removes poorly. Check your water report.",
    ratedDays: 180,
    variants: [cart("CAT", "BB_10", 4999, 5), cart("CAT", "BB_20", 7999, 5)],
  },
  {
    slug: "iron-manganese-cartridge",
    name: "Whole-house iron and manganese filter",
    category: "CARTRIDGE",
    description: "For well water with orange or black staining. Whole-house Big Blue housings only.",
    ratedDays: 180,
    variants: [cart("FE", "BB_10", 4999), cart("FE", "BB_20", 7999)],
  },
  // Under-sink lines: standard 2.5 in wide housings.
  {
    slug: "under-sink-sediment-cartridge",
    name: "Under-sink sediment cartridge",
    category: "CARTRIDGE",
    description:
      "The first stage under the sink and in RO systems. Spun polypropylene, sold in pairs for the 10 in size.",
    ratedDays: 180,
    variants: [
      cart("SED", "STD_10", 1099, 1, 2),
      cart("SED", "STD_10", 1099, 5, 2),
      cart("SED", "STD_10", 1099, 20, 2),
      cart("SED", "STD_10", 1099, 50, 2),
      cart("SED", "STD_20", 1699, 5),
      cart("SED", "STD_20", 1699, 20),
      cart("PLT", "STD_10", 1499, 20),
    ],
  },
  {
    slug: "under-sink-carbon-cartridge",
    name: "Under-sink carbon cartridge",
    category: "CARTRIDGE",
    description:
      "Reduces chlorine taste and odor and fine particles. Carbon block is the main drinking-water stage; granular carbon flows faster.",
    ratedDays: 180,
    variants: [
      cart("CB", "STD_10", 1299, 5),
      cart("CB", "STD_10", 1299, 10),
      cart("CB", "STD_20", 2299, 5),
      cart("GAC", "STD_10", 1199),
    ],
  },
];

// ─────────────────────────── Reverse osmosis ───────────────────────────

const roProducts: ProductSeed[] = [
  {
    slug: "ro-membrane-1812",
    name: "Reverse osmosis membrane, TFC 1812",
    category: "RO",
    description: "Standard under-sink RO membrane. Match the gallons per day to your system's label.",
    ratedDays: 730,
    variants: [
      { sku: "PF-RO-50", name: "50 gallons per day", priceCents: 4499, gpd: 50, supplier: "waterdrop" },
      { sku: "PF-RO-75", name: "75 gallons per day", priceCents: 4999, gpd: 75, supplier: "waterdrop" },
      { sku: "PF-RO-100", name: "100 gallons per day", priceCents: 5999, gpd: 100, supplier: "waterdrop" },
    ],
  },
  {
    slug: "ro-replacement-kit",
    name: "RO replacement filter kit",
    category: "RO",
    description:
      "Every pre-filter a standard under-sink RO system replaces each year, 10 × 2.5 in: sediment, granular carbon and carbon block, with or without the inline post-filter.",
    ratedDays: 365,
    variants: [
      {
        sku: "PF-RO-SET3",
        name: "3-stage kit: sediment, granular carbon, carbon block",
        priceCents: 3499,
        packSize: 3,
        format: "STD_10",
        supplier: "waterdrop",
      },
      {
        sku: "PF-RO-KIT4",
        name: "4-stage kit: adds the inline carbon post-filter",
        priceCents: 4499,
        packSize: 4,
        format: "STD_10",
        supplier: "waterdrop",
      },
      {
        sku: "PF-RO-KIT5MIN",
        name: "5-stage alkaline kit: adds post-filter and remineralization",
        priceCents: 5999,
        packSize: 5,
        format: "STD_10",
        supplier: "waterdrop",
      },
    ],
  },
  {
    slug: "ro-complete-kit",
    name: "RO complete replacement kit, with membrane",
    category: "RO",
    description:
      "Everything in a 5-stage RO system: three pre-filters, the membrane and the post-filter. For the membrane year, every 2 to 3 years; use the replacement kit in between.",
    ratedDays: 730,
    variants: [
      {
        sku: "PF-RO-KIT5-50",
        name: "5-stage kit with 50 GPD membrane",
        priceCents: 7999,
        packSize: 5,
        gpd: 50,
        supplier: "waterdrop",
      },
      {
        sku: "PF-RO-KIT5-75",
        name: "5-stage kit with 75 GPD membrane",
        priceCents: 8499,
        packSize: 5,
        gpd: 75,
        supplier: "waterdrop",
      },
      {
        sku: "PF-RO-KIT5-100",
        name: "5-stage kit with 100 GPD membrane",
        priceCents: 9499,
        packSize: 5,
        gpd: 100,
        supplier: "waterdrop",
      },
    ],
  },
  {
    slug: "ro-post-filter",
    name: "RO post-filter, inline",
    category: "RO",
    description:
      "The last stage before the faucet. Carbon polishes taste; remineralization adds calcium and magnesium back.",
    ratedDays: 365,
    variants: [
      { sku: "PF-RO-T33", name: "Inline carbon (T33)", priceCents: 1499, supplier: "waterdrop" },
      { sku: "PF-RO-MIN", name: "Remineralization", priceCents: 1799, supplier: "waterdrop" },
    ],
  },
];

// ─────────────────────────── Shower, pitcher, purifier ───────────────────────────

const showerProducts: ProductSeed[] = [
  {
    slug: "shower-filter-cartridge",
    name: "Shower filter cartridge",
    category: "SHOWER",
    description: "Reduces chlorine in shower water. Pick the cartridge that matches your shower filter housing.",
    ratedDays: 180,
    variants: [
      { sku: "PF-SH-KDF", name: "Universal multi-stage (KDF and carbon)", priceCents: 1499 },
      { sku: "PF-SH-VC", name: "Vitamin C", priceCents: 1499 },
      { sku: "PF-SH-HH", name: "Handheld shower cartridge", priceCents: 1299 },
    ],
  },
];

const pitcher = (slug: string, brand: string, ratedDays: number, priceCents: number, sku: string): ProductSeed => ({
  slug,
  name: `Pitcher filters for ${brand}, 3-pack`,
  category: "PITCHER",
  description: `Compatible replacement filters for ${brand} pitchers and dispensers.`,
  ratedDays,
  fits: [`${brand} pitchers and dispensers`],
  variants: [{ sku, name: "3-pack", priceCents, packSize: 3 }],
});

const pitcherProducts: ProductSeed[] = [
  pitcher("pitcher-filters-brita-standard", "Brita Standard", 60, 1999, "PF-PT-BRSTD-P3"),
  pitcher("pitcher-filters-brita-elite", "Brita Elite", 180, 2999, "PF-PT-BRELT-P3"),
  pitcher("pitcher-filters-pur", "PUR", 60, 1999, "PF-PT-PUR-P3"),
  pitcher("pitcher-filters-pur-plus", "PUR Plus", 60, 2299, "PF-PT-PURPL-P3"),
  pitcher("pitcher-filters-zerowater", "ZeroWater", 60, 2799, "PF-PT-ZERO-P3"),
];

const purifier = (
  slug: string,
  model: string,
  partNumbers: string[],
  priceCents: number,
  sku: string,
  ratedDays = 180,
): ProductSeed => ({
  slug,
  name: `Air purifier filter for ${model}`,
  category: "PURIFIER",
  description: `Compatible HEPA and carbon replacement for the ${model}.`,
  ratedDays,
  partNumbers,
  fits: [model],
  variants: [{ sku, name: "Filter set", priceCents }],
});

const purifierProducts: ProductSeed[] = [
  purifier("purifier-filter-levoit-core-300", "Levoit Core 300", ["CORE300-RF"], 2499, "PF-AP-LEV300"),
  purifier("purifier-filter-levoit-core-400s", "Levoit Core 400S", ["CORE400S-RF"], 3299, "PF-AP-LEV400S"),
  purifier("purifier-filter-levoit-core-600s", "Levoit Core 600S", ["CORE600S-RF"], 4499, "PF-AP-LEV600S"),
  purifier(
    "purifier-filter-coway-ap-1512hh",
    "Coway AP-1512HH and Airmega 200M",
    ["AP-1512HH", "AP-1518R"],
    2999,
    "PF-AP-COW1512",
  ),
  purifier("purifier-filter-honeywell-hpa300", "Honeywell HPA300", ["HRF-R3", "HRF-R1"], 2999, "PF-AP-HONR", 365),
  purifier("purifier-filter-winix-5500-2", "Winix 5500-2", ["115115"], 3499, "PF-AP-WIN5500"),
  purifier("purifier-filter-blueair-211", "Blueair Blue Pure 211+", ["211+"], 3499, "PF-AP-BLU211"),
];

// ─────────────────────────── Commercial food service ───────────────────────────
// Ice machine cartridges are Everpure (Pentair), to be bought through a foodservice
// distributor; prices sit under the retail listings found in research.
// Every line here needs a supplier before launch.

const foodserviceProducts: ProductSeed[] = [
  {
    slug: "ice-machine-filter-everpure",
    name: "Ice machine water filter cartridge, Everpure",
    category: "FOODSERVICE",
    description:
      "Everpure cartridges for ice machines: reduce chlorine taste, cysts and fine particles and inhibit scale. Replace every 6 months or at the rated gallons, whichever comes first.",
    ratedDays: 180,
    partNumbers: [
      "EV9612-22",
      "EV961222",
      "I2000-2",
      "EV9612-32",
      "EV961232",
      "I4000-2",
      "EV9692-71",
      "EV969271",
      "7FC-S",
    ],
    fits: ["Everpure QC7I filter heads"],
    variants: [
      {
        sku: "PF-FS-EVI2000",
        name: "i2000² (EV9612-22), 9,000 gal",
        priceCents: 11999,
        supplier: "everpure-distributor",
      },
      {
        sku: "PF-FS-EVI4000",
        name: "i4000² (EV9612-32), 12,000 gal",
        priceCents: 12999,
        supplier: "everpure-distributor",
      },
      {
        sku: "PF-FS-EV7FCS",
        name: "7FC-S (EV9692-71), 25,000 gal",
        priceCents: 15999,
        supplier: "everpure-distributor",
      },
    ],
  },
  {
    slug: "coffee-espresso-filter-cartridge",
    name: "Coffee and espresso filter cartridge",
    category: "FOODSERVICE",
    description:
      "Scale control and chlorine reduction for coffee brewers and espresso machines. Match the capacity to your daily volume.",
    ratedDays: 180,
    variants: [
      { sku: "PF-FS-COF-S", name: "Up to 6,000 gal", priceCents: 8999 },
      { sku: "PF-FS-COF-L", name: "Up to 12,000 gal", priceCents: 12999 },
    ],
  },
  {
    slug: "steam-oven-scale-cartridge",
    name: "Combi and steam oven scale-reduction cartridge",
    category: "FOODSERVICE",
    description:
      "Protects steam generators in combi ovens and steamers from scale. Check the oven maker's water requirements.",
    ratedDays: 180,
    variants: [{ sku: "PF-FS-STEAM", name: "Single cartridge", priceCents: 13999 }],
  },
  {
    slug: "hood-baffle-grease-filter",
    name: "Kitchen hood baffle grease filters, stainless steel, 6-pack",
    category: "FOODSERVICE",
    description:
      "430 stainless baffle filters for commercial exhaust hoods, 2 in deep. Sizes are nominal height × width; measure your current filters. Clean weekly; replace when bent or worn.",
    ratedDays: 365,
    variants: (
      [
        [16, 16, 9999],
        [16, 20, 10999],
        [16, 25, 12999],
        [20, 16, 10999],
        [20, 20, 11999],
        [20, 25, 13999],
        [25, 16, 12999],
        [25, 20, 13999],
      ] as const
    ).map(([h, w, priceCents]) => ({
      sku: `PF-FS-HOOD-${h}X${w}-P6`,
      name: `${h} × ${w} × 2, 6-pack`,
      priceCents,
      packSize: 6,
      heightIn: h,
      widthIn: w,
      depthIn: 2,
    })),
  },
];

// ─────────────────────────── Industrial ───────────────────────────
// A starter range of the most standardized items. Most industrial filters are
// bought by OEM part number (Donaldson, Parker, Hydac, Baldwin and others);
// that cross-reference catalog comes with an industrial distributor. Prices
// are estimates until quoted.

const industrialProducts: ProductSeed[] = [
  {
    slug: "spin-on-hydraulic-filter",
    name: "Spin-on hydraulic filter",
    category: "HYDRAULIC",
    description:
      "Spin-on elements for hydraulic return and suction lines on mobile and plant equipment. Match the thread and micron rating to the filter head; change at the equipment's service interval or when the bypass indicator trips.",
    ratedDays: 180,
    variants: [
      { sku: "PF-HY-SO-112-10", name: "1-12 UNF thread, 10 µm", priceCents: 2799 },
      { sku: "PF-HY-SO-112-25", name: "1-12 UNF thread, 25 µm", priceCents: 2499 },
      { sku: "PF-HY-SO-1516-10", name: "1-1/2-16 UN thread, 10 µm", priceCents: 3499 },
      { sku: "PF-HY-SO-1516-25", name: "1-1/2-16 UN thread, 25 µm", priceCents: 3199 },
    ],
  },
  {
    slug: "spin-on-lube-oil-filter",
    name: "Spin-on lube oil filter, compressors and generators",
    category: "LUBE_OIL",
    description:
      "Full-flow oil filters for air compressors, generator sets and stationary engines. Check the thread and the bypass valve setting against the old filter.",
    ratedDays: 90,
    variants: [
      { sku: "PF-LO-SO-3416", name: "3/4-16 UNF thread", priceCents: 1999 },
      { sku: "PF-LO-SO-112", name: "1-12 UNF thread", priceCents: 2699 },
      { sku: "PF-LO-SO-1516", name: "1-1/2-16 UN thread", priceCents: 3499 },
    ],
  },
  {
    slug: "dust-collector-cartridge",
    name: "Dust collector cartridge filter",
    category: "DUST_COLLECTION",
    description:
      "Pleated cartridges for pulse-jet dust collectors. Cellulose blend suits general dust; spun-bond polyester sheds moisture and fine dust better. Confirm diameter, length and end caps before ordering.",
    ratedDays: 365,
    variants: [
      { sku: "PF-DC-1275X26-CB", name: "12.75 in OD × 26 in, cellulose blend", priceCents: 8999 },
      { sku: "PF-DC-1275X26-PE", name: "12.75 in OD × 26 in, spun-bond polyester", priceCents: 12999 },
      { sku: "PF-DC-1385X26-CB", name: "13.85 in OD × 26 in, cellulose blend", priceCents: 9499 },
      { sku: "PF-DC-1385X26-PE", name: "13.85 in OD × 26 in, spun-bond polyester", priceCents: 13999 },
    ],
  },
  {
    slug: "dust-collector-bag",
    name: "Dust collector filter bags, polyester felt, 10-pack",
    category: "DUST_COLLECTION",
    description: "16 oz polyester felt bags for baghouse collectors, snap-band top. Sized by diameter × length.",
    ratedDays: 365,
    variants: [
      { sku: "PF-DB-5X120-P10", name: "5 × 120 in, 10-pack", priceCents: 22999, packSize: 10 },
      { sku: "PF-DB-6X120-P10", name: "6 × 120 in, 10-pack", priceCents: 25999, packSize: 10 },
      { sku: "PF-DB-6X144-P10", name: "6 × 144 in, 10-pack", priceCents: 29999, packSize: 10 },
    ],
  },
];

export const products: ProductSeed[] = [
  ...airProducts,
  ...fridgeProducts,
  ...cartridgeProducts,
  ...roProducts,
  ...showerProducts,
  ...pitcherProducts,
  ...purifierProducts,
  ...foodserviceProducts,
  ...industrialProducts,
];
