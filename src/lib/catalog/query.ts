// Parses what a customer types into Find my filter. Pure, so it is unit tested
// and safe to share; the database search lives in src/lib/data/catalog.ts.

export type SizeQuery = { kind: "size"; width: number; height: number; depth?: number };
export type TextQuery = {
  kind: "text";
  /** Upper-case letters and digits only, for part number matching. */
  code: string;
  /** Lower-case words for name and description matching. */
  words: string[];
  appliance?: ApplianceHint;
};
export type ParsedQuery = SizeQuery | TextQuery;

/** Nominal air filter sizes run 10 to 30 in on a side and 1 to 6 in deep. */
const SIDE = { min: 8, max: 36 };
const DEPTH = { min: 0.5, max: 6 };

const NUM = String.raw`(\d{1,2}(?:\.\d{1,3})?)`;
const SEP = String.raw`\s*(?:x|×|\*|by)\s*`;
const SIZE_RE = new RegExp(String.raw`^${NUM}${SEP}${NUM}(?:${SEP}${NUM})?(?:\s*(?:in|inch|inches|"))?$`, "i");

/**
 * Round an actual size (19.75 × 24.75 × 0.75) to the nominal size printed on
 * the frame (20 × 25 × 1). Nominal sizes are whole inches.
 */
const nominal = (n: number) => Math.max(1, Math.round(n));

export function parseQuery(raw: string): ParsedQuery | null {
  const q = raw.trim().replace(/\s+/g, " ");
  if (!q) return null;

  const m = SIZE_RE.exec(q);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const c = m[3] === undefined ? undefined : Number(m[3]);
    const sidesOk = [a, b].every((n) => n >= SIDE.min && n <= SIDE.max);
    const depthOk = c === undefined || (c >= DEPTH.min && c <= DEPTH.max);
    if (sidesOk && depthOk) {
      const [w, h] = [nominal(a), nominal(b)].sort((x, y) => x - y);
      return { kind: "size", width: w, height: h, depth: c === undefined ? undefined : nominal(c) };
    }
  }

  const code = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const words = q
    .toLowerCase()
    .split(/[^a-z0-9µ]+/)
    .filter((w) => w.length >= 2)
    .slice(0, 6);
  if (!code && words.length === 0) return null;
  return { kind: "text", code, words, appliance: applianceHint(code) };
}

export type ApplianceHint = { brand: string; kind: "refrigerator"; search: string };

/**
 * Refrigerator model numbers start with a brand-specific prefix. We don't hold
 * a model-to-filter table yet, so a model number narrows the results to that
 * brand's filters and the page asks the customer to check the part number.
 * Ordered longest prefix first within a brand.
 */
const FRIDGE_PREFIXES: { brand: string; search: string; prefixes: string[] }[] = [
  {
    brand: "Whirlpool, KitchenAid, Maytag or Amana",
    search: "whirlpool",
    prefixes: [
      "WRS",
      "WRF",
      "WRX",
      "WRB",
      "WRT",
      "WRV",
      "WRQ",
      "KRF",
      "KRS",
      "KRM",
      "KBF",
      "MFI",
      "MSS",
      "MFT",
      "MRT",
      "MFF",
      "ASD",
      "ABB",
      "AFI",
    ],
  },
  {
    brand: "GE or Café",
    search: "ge",
    prefixes: [
      "GSS",
      "GSE",
      "GSH",
      "GFE",
      "GNE",
      "GYE",
      "GZS",
      "GDE",
      "GWE",
      "PFE",
      "PYE",
      "PSS",
      "PSE",
      "PWE",
      "CFE",
      "CYE",
      "CWE",
    ],
  },
  { brand: "Samsung", search: "samsung", prefixes: ["RF2", "RF3", "RS2", "RH2", "RF1"] },
  {
    brand: "LG",
    search: "lg",
    prefixes: ["LRMV", "LRFV", "LRSC", "LMXS", "LMXC", "LFXS", "LFXC", "LRFX", "LSXS", "LFCS", "LMWS"],
  },
  {
    brand: "Frigidaire or Electrolux",
    search: "frigidaire",
    prefixes: ["FFSS", "FGHS", "FRSS", "FPBS", "FGHB", "FFHB", "LFSS", "FGSS", "PRSC", "GRSS", "EW23", "EI23"],
  },
];

export function applianceHint(code: string): ApplianceHint | undefined {
  // Model numbers are long and mix letters and digits; part numbers can look
  // similar, so a part number match always wins over this hint.
  if (code.length < 7 || !/\d/.test(code)) return undefined;
  for (const b of FRIDGE_PREFIXES) {
    if (b.prefixes.some((p) => code.startsWith(p))) return { brand: b.brand, kind: "refrigerator", search: b.search };
  }
  return undefined;
}

/** "20 × 25 × 1" or "20 × 25" for display. */
export const sizeLabel = (s: Pick<SizeQuery, "width" | "height" | "depth">) =>
  [s.width, s.height, s.depth].filter((n) => n !== undefined).join(" × ");
