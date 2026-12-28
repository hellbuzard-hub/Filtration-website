/**
 * Filter makers that ship to homes, for people we can't visit. We don't
 * ship filters ourselves. Remove an entry here to take it off the site.
 */
export const SHIPS_TO_HOMES = [
  { name: "Nordic Pure", sells: "air filters", href: "https://www.nordicpure.com" },
  { name: "Filterbuy", sells: "air filters", href: "https://filterbuy.com" },
  { name: "Waterdrop", sells: "water filters", href: "https://www.waterdropfilter.com" },
] as const;
