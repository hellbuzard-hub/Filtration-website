/** SKU of a pleated air filter: PF-AF-20X25X1-M11. Used by the seed and the size picker. */
export const airSku = (w: number, h: number, d: number, merv: number) => `PF-AF-${w}X${h}X${d}-M${merv}`;

export const FORMAT_LABEL: Record<string, string> = {
  STD_10: "Standard 10 × 2.5 in",
  STD_20: "Standard 20 × 2.5 in",
  BB_10: "Big Blue 10 × 4.5 in",
  BB_20: "Big Blue 20 × 4.5 in",
};
