import { SERVICE_CENTERS, SERVICE_RADIUS_MILES, SERVICE_ZIPS } from "./zips";

export { SERVICE_CENTERS, SERVICE_RADIUS_MILES };

/** Plain-words description of where hand delivery and replacement run. */
export const SERVICE_AREA_TEXT = `within ${SERVICE_RADIUS_MILES} miles of Dayton or Springfield, Ohio`;

/**
 * True when hand delivery and hand replacement are offered at this ZIP code.
 * Accepts ZIP or ZIP+4. Decided by the ZIP's center point, so an address near
 * the edge of the radius may fall either side; the list is the rule.
 */
export function inServiceArea(postalCode: string | null | undefined): boolean {
  const zip = postalCode?.trim().slice(0, 5) ?? "";
  return /^\d{5}$/.test(zip) && SERVICE_ZIPS.has(zip);
}
