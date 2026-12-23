import type { PlanId } from "./plans";
import { addDays, defaultShipOn, type Location, type SubscribedFilter } from "./schedule";

/**
 * Sample data for the hub preview until accounts and Stripe subscriptions are
 * connected (steps 2 and 4). Dates are relative to `today` so the preview
 * always shows a realistic mix of states.
 */
export function sampleLocations(today: string): Location[] {
  const f = (
    p: Omit<SubscribedFilter, "nextShipOn" | "paused" | "intervalDays" | "installedOn" | "plan"> & {
      ageDays: number;
      intervalDays?: number;
      paused?: boolean;
      plan?: PlanId;
    },
  ): SubscribedFilter => {
    const intervalDays = p.intervalDays ?? p.ratedDays;
    const installedOn = addDays(today, -p.ageDays);
    const base = { ...p, intervalDays, installedOn, paused: !!p.paused, plan: p.plan ?? "good" };
    delete (base as { ageDays?: number }).ageDays;
    return { ...base, nextShipOn: p.paused ? null : defaultShipOn({ installedOn, intervalDays }, today) };
  };

  return [
    {
      id: "loc-home",
      name: "Home",
      address: "41 Alder Lane, Kettering, OH 45429",
      kind: "home",
      handService: true,
      filters: [
        f({
          id: "f1",
          label: "Kitchen refrigerator",
          product: "Refrigerator water filter, replaces Whirlpool EDR1RXD1",
          sku: "PF-RF-EDR1RXD1",
          quantity: 1,
          unitPriceCents: 1999,
          ratedDays: 180,
          ageDays: 168,
        }),
        f({
          id: "f2",
          label: "Under-sink, carbon stage",
          product: "Carbon block cartridge, 10 × 2.5 in, 5 µm",
          sku: "PF-CB-STD10-5",
          quantity: 1,
          unitPriceCents: 1299,
          ratedDays: 180,
          ageDays: 70,
        }),
        f({
          id: "f3",
          label: "Under-sink, RO membrane",
          product: "50 GPD reverse osmosis membrane",
          sku: "PF-RO-50",
          quantity: 1,
          unitPriceCents: 4499,
          ratedDays: 730,
          ageDays: 300,
        }),
        f({
          id: "f4",
          label: "Furnace return",
          product: "Pleated air filter, MERV 11, 20 × 25 × 1",
          sku: "PF-AF-20X25X1-M11",
          quantity: 2,
          unitPriceCents: 1099,
          merv: 11,
          depthIn: 1,
          ratedDays: 90,
          ageDays: 52,
          plan: "good",
        }),
        f({
          id: "f5",
          label: "Primary shower",
          product: "Vitamin C shower cartridge",
          sku: "PF-SH-VC",
          quantity: 1,
          unitPriceCents: 1499,
          ratedDays: 90,
          ageDays: 20,
          paused: true,
        }),
      ],
    },
    {
      id: "loc-plant",
      name: "Eastside Office",
      address: "1800 Industrial Way, Suite 4, Fairborn, OH 45324",
      kind: "business",
      handService: true,
      poNumber: "PO-24-1187",
      filters: [
        f({
          id: "f6",
          label: "Rooftop unit RTU-2",
          product: "Pleated air filter, MERV 13, 24 × 24 × 2",
          sku: "PF-AF-24X24X2-M13",
          quantity: 4,
          unitPriceCents: 2099,
          merv: 13,
          depthIn: 2,
          ratedDays: 90,
          ageDays: 84,
          plan: "best",
        }),
        f({
          id: "f7",
          label: "Building water, sediment stage",
          product: "Sediment cartridge, spun polypropylene, 20 × 4.5 in Big Blue, 5 µm",
          sku: "PF-SED-BB20-5",
          quantity: 2,
          unitPriceCents: 2499,
          ratedDays: 90,
          ageDays: 31,
        }),
        f({
          id: "f8",
          label: "Break room refrigerator",
          product: "Refrigerator water filter, replaces GE RPWFE",
          sku: "PF-RF-RPWFE",
          quantity: 1,
          unitPriceCents: 1999,
          ratedDays: 180,
          ageDays: 190,
        }),
      ],
    },
    {
      id: "loc-diner",
      name: "Riverside Diner",
      address: "220 North Limestone Street, Springfield, OH 45502",
      kind: "business",
      handService: true,
      industrialService: true,
      filters: [
        f({
          id: "f9",
          label: "Ice machine",
          product: "Ice machine water filter cartridge, Everpure, i2000² (EV9612-22), 9,000 gal",
          sku: "PF-FS-EVI2000",
          quantity: 1,
          unitPriceCents: 11999,
          ratedDays: 180,
          ageDays: 150,
          plan: "industrial",
        }),
        f({
          id: "f10",
          label: "Coffee brewer",
          product: "Coffee and espresso filter cartridge, up to 6,000 gal",
          sku: "PF-FS-COF-S",
          quantity: 1,
          unitPriceCents: 8999,
          ratedDays: 180,
          ageDays: 40,
          plan: "industrial",
        }),
        f({
          id: "f11",
          label: "Line hood, grease filters",
          product: "Kitchen hood baffle grease filters, stainless steel, 20 × 20 × 2, 6-pack",
          sku: "PF-FS-HOOD-20X20-P6",
          quantity: 2,
          unitPriceCents: 11999,
          ratedDays: 365,
          ageDays: 200,
          plan: "industrial",
        }),
        f({
          id: "f12",
          label: "Dining room RTU",
          product: "Pleated air filter, MERV 11, 20 × 25 × 2",
          sku: "PF-AF-20X25X2-M11",
          quantity: 4,
          unitPriceCents: 1549,
          merv: 11,
          depthIn: 2,
          ratedDays: 90,
          ageDays: 75,
          plan: "industrial",
        }),
      ],
    },
  ];
}
