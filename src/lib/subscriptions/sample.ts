import type { PlanId } from "./plans";
import { addDays, defaultShipOn, type Location, type SubscribedFilter } from "./schedule";

/**
 * Sample data for the hub preview until accounts and Stripe subscriptions are
 * connected (steps 2 and 4). Dates are relative to `today` so the preview
 * always shows a realistic mix of states.
 */
export function sampleLocations(today: string): Location[] {
  const f = (p: Omit<SubscribedFilter, "nextShipOn" | "paused" | "intervalDays" | "installedOn" | "plan"> & { ageDays: number; intervalDays?: number; paused?: boolean; plan?: PlanId }): SubscribedFilter => {
    const intervalDays = p.intervalDays ?? p.ratedDays;
    const installedOn = addDays(today, -p.ageDays);
    const base = { ...p, intervalDays, installedOn, paused: !!p.paused, plan: p.plan ?? "value" };
    delete (base as { ageDays?: number }).ageDays;
    return { ...base, nextShipOn: p.paused ? null : defaultShipOn({ installedOn, intervalDays }, today) };
  };

  return [
    {
      id: "loc-home",
      name: "Home",
      address: "41 Alder Lane, Portland, OR 97214",
      kind: "home",
      filters: [
        f({ id: "f1", label: "Kitchen refrigerator", product: "Refrigerator water filter, fits Whirlpool EDR1RXD1", sku: "PF-RF-EDR1", quantity: 1, unitPriceCents: 1999, ratedDays: 180, ageDays: 168, plan: "good" }),
        f({ id: "f2", label: "Under-sink, carbon stage", product: "10 in carbon block cartridge, 5 µm", sku: "PF-CB-10-5", quantity: 1, unitPriceCents: 1299, ratedDays: 180, ageDays: 70 }),
        f({ id: "f3", label: "Under-sink, RO membrane", product: "50 GPD reverse osmosis membrane", sku: "PF-RO-50", quantity: 1, unitPriceCents: 4499, ratedDays: 730, ageDays: 300 }),
        f({ id: "f4", label: "Furnace return", product: "Pleated air filter 20 × 25 × 1, MERV 11", sku: "PF-AF-20251-M11", quantity: 2, unitPriceCents: 1099, ratedDays: 90, ageDays: 52, plan: "best" }),
        f({ id: "f5", label: "Primary shower", product: "Vitamin C shower cartridge", sku: "PF-SH-VC", quantity: 1, unitPriceCents: 1499, ratedDays: 90, ageDays: 20, paused: true }),
      ],
    },
    {
      id: "loc-plant",
      name: "Riverside Plant",
      address: "1800 Industrial Way, Dock 4, Tacoma, WA 98421",
      kind: "business",
      poNumber: "PO-24-1187",
      filters: [
        f({ id: "f6", label: "Air handler AHU-2", product: "Pleated panel 24 × 24 × 2, MERV 13", sku: "PF-AF-24242-M13", quantity: 48, unitPriceCents: 2099, ratedDays: 90, ageDays: 84, plan: "best" }),
        f({ id: "f7", label: "Process water, line 2 prefilter", product: "Melt-blown cartridge 20 in × 4.5 in, 25 µm", sku: "PF-MB-20BB-25", quantity: 12, unitPriceCents: 2275, ratedDays: 60, ageDays: 31 }),
        f({ id: "f8", label: "Break room ice machine", product: "Scale-inhibiting ice machine cartridge", sku: "PF-ICE-SI", quantity: 1, unitPriceCents: 8900, ratedDays: 180, ageDays: 190 }),
      ],
    },
  ];
}
