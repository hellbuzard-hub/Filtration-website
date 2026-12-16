// The residential launch catalog, from docs/suppliers-and-sizes.md.
// Seeded with `npm run db:seed` (idempotent: upserts by product slug and SKU).
//
// Prices are the proposed one-time prices in cents; subscriptions take the
// plan discount off these. Costs are left empty until suppliers quote.
// Cross-reference part numbers are the commonly published ones and must be
// checked against the chosen supplier's compatibility chart before launch.

import type { CartridgeFormat, Category } from "../../src/generated/prisma/enums";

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
    terms: "Drop-ship with no minimum order, about 50% off retail. Distributor program: $10,000 first order, $20,000 after.",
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
export const AIR_SIZES: Record<1 | 2 | 4 | 5, [number, number][]> = {
  1: [
    [10, 10], [10, 20], [10, 24], [10, 30],
    [12, 12], [12, 20], [12, 24], [12, 25], [12, 30], [12, 36],
    [14, 14], [14, 20], [14, 24], [14, 25], [14, 30],
    [15, 20], [15, 25],
    [16, 16], [16, 20], [16, 24], [16, 25], [16, 30],
    [18, 18], [18, 20], [18, 24], [18, 25], [18, 30],
    [20, 20], [20, 24], [20, 25], [20, 30],
    [22, 22],
    [24, 24], [24, 30],
    [25, 25],
  ],
  2: [[12, 24], [14, 20], [14, 24], [14, 25], [16, 20], [16, 24], [16, 25], [18, 24], [20, 20], [20, 24], [20, 25], [24, 24]],
  4: [[12, 24], [14, 25], [16, 20], [16, 25], [20, 20], [20, 24], [20, 25], [24, 24]],
  5: [[16, 25], [20, 25]],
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
    description: "Captures smoke particles and most bacteria-sized particles. Check that your system can take a MERV 13 filter.",
    ratedDays: 90,
  },
};

export const airSku = (w: number, h: number, d: number, merv: number) => `PF-AF-${w}X${h}X${d}-M${merv}`;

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

const fridge = (
  slug: string,
  brand: string,
  part: string,
  partNumbers: string[],
  fits: string[],
): ProductSeed => ({
  slug,
  name: `Refrigerator water filter, replaces ${brand} ${part}`,
  category: "FRIDGE",
  description: `Compatible replacement for ${brand} ${part}. Reduces chlorine taste and odor. Replace every 6 months or at the fridge's filter light.`,
  ratedDays: 180,
  partNumbers,
  fits,
  variants: [{ sku: `PF-RF-${part.replace(/[^A-Z0-9]/gi, "").toUpperCase()}`, name: "Compatible, single", priceCents: 1999, supplier: "waterdrop" }],
});

const fridgeProducts: ProductSeed[] = [
  fridge("fridge-filter-edr1rxd1", "Whirlpool", "EDR1RXD1", ["EDR1RXD1", "W10295370A", "W10295370", "P4RFWB"], ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 1)"]),
  fridge("fridge-filter-edr2rxd1", "Whirlpool", "EDR2RXD1", ["EDR2RXD1", "W10413645A"], ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 2)"]),
  fridge("fridge-filter-edr3rxd1", "Whirlpool", "EDR3RXD1", ["EDR3RXD1", "4396710", "4396508"], ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 3)"]),
  fridge("fridge-filter-edr4rxd1", "Whirlpool", "EDR4RXD1", ["EDR4RXD1", "UKF8001", "4396395"], ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 4)"]),
  fridge("fridge-filter-edr5rxd1", "Whirlpool", "EDR5RXD1", ["EDR5RXD1"], ["Whirlpool, KitchenAid, Maytag and Amana (EveryDrop Filter 5)"]),
  fridge("fridge-filter-ge-mwf", "GE", "MWF", ["MWF", "MWFP", "MWFA", "GWF"], ["GE side-by-side refrigerators"]),
  fridge("fridge-filter-ge-xwf", "GE", "XWF", ["XWF"], ["GE refrigerators"]),
  fridge("fridge-filter-ge-xwfe", "GE", "XWFE", ["XWFE"], ["GE French-door refrigerators"]),
  fridge("fridge-filter-ge-rpwfe", "GE", "RPWFE", ["RPWFE"], ["GE French-door refrigerators"]),
  fridge("fridge-filter-samsung-da29-00020b", "Samsung", "DA29-00020B", ["DA29-00020B", "DA29-00020A", "HAF-CIN"], ["Samsung French-door refrigerators"]),
  fridge("fridge-filter-samsung-da97-08006a", "Samsung", "DA97-08006A", ["DA97-08006A", "HAF-QIN"], ["Samsung refrigerators"]),
  fridge("fridge-filter-samsung-da29-00003g", "Samsung", "DA29-00003G", ["DA29-00003G", "DA29-00003B", "HAFCU1"], ["Samsung side-by-side refrigerators"]),
  fridge("fridge-filter-lg-lt700p", "LG", "LT700P", ["LT700P", "ADQ36006101"], ["LG French-door refrigerators"]),
  fridge("fridge-filter-lg-lt800p", "LG", "LT800P", ["LT800P", "ADQ73613401"], ["LG refrigerators"]),
  fridge("fridge-filter-lg-lt1000p", "LG", "LT1000P", ["LT1000P", "ADQ747935"], ["LG refrigerators"]),
  fridge("fridge-filter-frigidaire-eptwfu01", "Frigidaire", "EPTWFU01", ["EPTWFU01"], ["Frigidaire and Electrolux (PureSource Ultra II)"]),
  fridge("fridge-filter-frigidaire-ultrawf", "Frigidaire", "ULTRAWF", ["ULTRAWF"], ["Frigidaire and Electrolux (PureSource Ultra)"]),
  fridge("fridge-filter-frigidaire-wf3cb", "Frigidaire", "WF3CB", ["WF3CB"], ["Frigidaire (PureSource 3)"]),
];

// ─────────────────────────── Cartridges ───────────────────────────

const FORMAT_NAME: Record<CartridgeFormat, string> = {
  STD_10: "10 × 2.5 in",
  STD_20: "20 × 2.5 in",
  BB_10: "10 × 4.5 in Big Blue",
  BB_20: "20 × 4.5 in Big Blue",
};

const cart = (prefix: string, format: CartridgeFormat, priceCents: number, micron?: number, packSize = 1, supplier = "pentek-distributor"): VariantSeed => ({
  sku: `PF-${prefix}-${format.replace("_", "")}${micron ? `-${micron}` : ""}${packSize > 1 ? `-P${packSize}` : ""}`,
  name: `${FORMAT_NAME[format]}${micron ? `, ${micron} µm` : ""}${packSize > 1 ? `, ${packSize}-pack` : ""}`,
  priceCents,
  packSize,
  format,
  micron,
  supplier,
});

const cartridgeProducts: ProductSeed[] = [
  {
    slug: "sediment-cartridge-polypropylene",
    name: "Sediment cartridge, spun polypropylene",
    category: "CARTRIDGE",
    description: "Traps sand, rust and silt ahead of carbon and RO stages. Lower micron catches finer particles but clogs sooner.",
    ratedDays: 90,
    variants: [
      cart("SED", "STD_10", 1099, 1, 2), cart("SED", "STD_10", 1099, 5, 2), cart("SED", "STD_10", 1099, 20, 2), cart("SED", "STD_10", 1099, 50, 2),
      cart("SED", "STD_20", 1699, 5), cart("SED", "STD_20", 1699, 20),
      cart("SED", "BB_10", 1699, 5), cart("SED", "BB_10", 1699, 20),
      cart("SED", "BB_20", 2499, 5), cart("SED", "BB_20", 2499, 20), cart("SED", "BB_20", 2499, 50),
    ],
  },
  {
    slug: "sediment-cartridge-pleated",
    name: "Sediment cartridge, pleated and washable",
    category: "CARTRIDGE",
    description: "Rinse and reuse a few times before replacing. Good for wells with heavy sediment.",
    ratedDays: 180,
    variants: [cart("PLT", "STD_10", 1499, 20), cart("PLT", "BB_10", 2999, 20), cart("PLT", "BB_20", 3999, 20)],
  },
  {
    slug: "carbon-block-cartridge",
    name: "Carbon block cartridge",
    category: "CARTRIDGE",
    description: "Reduces chlorine taste and odor and fine particles. The main drinking-water stage under the sink or for the whole house.",
    ratedDays: 180,
    variants: [
      cart("CB", "STD_10", 1299, 5), cart("CB", "STD_10", 1299, 10),
      cart("CB", "STD_20", 2299, 5),
      cart("CB", "BB_10", 3499, 5), cart("CB", "BB_10", 3499, 10),
      cart("CB", "BB_20", 5999, 5), cart("CB", "BB_20", 5999, 10),
    ],
  },
  {
    slug: "granular-carbon-cartridge",
    name: "Granular activated carbon cartridge",
    category: "CARTRIDGE",
    description: "Reduces chlorine taste and odor with high flow. Often the second stage in RO systems.",
    ratedDays: 180,
    variants: [cart("GAC", "STD_10", 1199)],
  },
  {
    slug: "iron-manganese-cartridge",
    name: "Iron and manganese cartridge",
    category: "CARTRIDGE",
    description: "For well water with orange or black staining. Whole-house Big Blue housings only.",
    ratedDays: 180,
    variants: [cart("FE", "BB_10", 4999), cart("FE", "BB_20", 7999)],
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
    slug: "ro-yearly-stage-set",
    name: "RO yearly filter set",
    category: "RO",
    description: "The three pre-filters most RO systems replace each year: sediment, granular carbon and carbon block, 10 × 2.5 in.",
    ratedDays: 365,
    variants: [{ sku: "PF-RO-SET3", name: "3-stage set", priceCents: 3499, packSize: 3, format: "STD_10", supplier: "waterdrop" }],
  },
  {
    slug: "ro-post-filter",
    name: "RO post-filter, inline",
    category: "RO",
    description: "The last stage before the faucet. Carbon polishes taste; remineralization adds calcium and magnesium back.",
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

const purifier = (slug: string, model: string, partNumbers: string[], priceCents: number, sku: string, ratedDays = 180): ProductSeed => ({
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
  purifier("purifier-filter-coway-ap-1512hh", "Coway AP-1512HH and Airmega 200M", ["AP-1512HH", "AP-1518R"], 2999, "PF-AP-COW1512"),
  purifier("purifier-filter-honeywell-hpa300", "Honeywell HPA300", ["HRF-R3", "HRF-R1"], 2999, "PF-AP-HONR", 365),
  purifier("purifier-filter-winix-5500-2", "Winix 5500-2", ["115115"], 3499, "PF-AP-WIN5500"),
  purifier("purifier-filter-blueair-211", "Blueair Blue Pure 211+", ["211+"], 3499, "PF-AP-BLU211"),
];

export const products: ProductSeed[] = [
  ...airProducts,
  ...fridgeProducts,
  ...cartridgeProducts,
  ...roProducts,
  ...showerProducts,
  ...pitcherProducts,
  ...purifierProducts,
];
