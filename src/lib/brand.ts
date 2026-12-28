// The company name in one place. Import it instead of typing it.
export const BRAND = "Pureholt Filtration";
export const BRAND_SHORT = "Pureholt";
export const TAGLINE = "The right filter. At the right time. Without hassle.";

/** The founders' own words, from their service information package. */
export const PHILOSOPHY =
  "Professional service, honest pricing and genuine customer care should be the standard, not the exception.";
export const VALUES = [
  { name: "Integrity", body: "Recommend only what is needed." },
  { name: "Reliability", body: "Show up when promised." },
  { name: "Quality", body: "Do it correctly, without cutting corners." },
  { name: "Convenience", body: "Make routine service effortless." },
  { name: "Community", body: "Support local businesses." },
  { name: "Accountability", body: "Stand behind our work." },
] as const;

/** For as long as the company registration and insurance are not in place. Then set it to null: it leaves every page. */
export const OPENING_NOTE: string | null =
  "We're setting up now and taking requests. First visits start once our company registration and insurance are in place, and we tell you the date before you agree to anything.";
