import { test } from "node:test";
import assert from "node:assert/strict";
import { isPlanId, planAllowed } from "@/lib/subscriptions/plans";
import {
  addOnCents,
  BASE_VISIT_CENTS,
  dayCharge,
  EXTRA_FILTER_CENTS,
  industrialFits,
  industrialVisitCharge,
  installedCents,
  MERV_RATINGS,
  mervTier,
  SMOKE_BATTERY_CENTS,
  SMOKE_BATTERY_OFFERED,
  VISIT_PRICE_CENTS,
  visitCharge,
  visitName,
} from "@/lib/subscriptions/visits";
import { inServiceArea } from "@/lib/service-area";
import {
  addDays,
  applyAction,
  dueWithin,
  nextCharge,
  setIndustrialService,
  upcomingVisits,
  type Location,
  type SubscribedFilter,
} from "@/lib/subscriptions/schedule";

const air = (quantity: number, merv: number, depthIn = 1) => ({ quantity, unitPriceCents: 1099, merv, depthIn });

test("a higher MERV rating costs more on every visit plan, and Reserve more than Signature", () => {
  for (const id of ["good", "best"] as const) {
    const [m8, m11, m13] = MERV_RATINGS.map((m) => visitCharge([air(2, m)], id).totalCents);
    assert.ok(m8 < m11 && m11 < m13, `${id}: ${m8} ${m11} ${m13}`);
  }
  for (const m of MERV_RATINGS) assert.ok(VISIT_PRICE_CENTS.good[m] < VISIT_PRICE_CENTS.best[m]);
  assert.deepEqual([7, 8, 11, 12, 13, 14].map(mervTier), [8, 8, 11, 11, 13, 13]);
});

test("the catalog shows a one-filter visit for air filters and the added amount for others", () => {
  assert.equal(addOnCents({ unitPriceCents: 1099, quantity: 2 }), 934 * 2);
  assert.equal(installedCents({ priceCents: 1099, merv: 11, depthIn: 1 }), 5500);
  assert.equal(installedCents({ priceCents: 1099, merv: 11, depthIn: 4 }), 5500 + 1700);
  assert.equal(installedCents({ priceCents: 1999, merv: null, depthIn: null }), 1699);
});

// This needs state fire certificates and insurance first. See the note beside the switch before changing it.
test("smoke detector batteries are $49 a home visit and stay switched off for now", () => {
  assert.equal(SMOKE_BATTERY_CENTS, 4900);
  assert.equal(SMOKE_BATTERY_OFFERED, false);
});

test("Signature covers two filters, then each extra is priced by its rating", () => {
  assert.equal(visitCharge([air(2, 11)], "good").totalCents, 6900);
  assert.equal(visitCharge([air(3, 11)], "good").totalCents, 6900 + 1400);
  assert.equal(visitCharge([air(4, 8)], "good").totalCents, 6500 + 2 * 1200);
  // Mixed ratings: the highest sets the plan price and is covered first.
  assert.equal(visitCharge([air(2, 8), air(1, 13)], "good").totalCents, 7500 + 1200);
});

test("one filter on a visit is Essential, and a second brings it to the Signature price", () => {
  for (const m of MERV_RATINGS) {
    assert.equal(visitCharge([air(1, m)], "good").totalCents, BASE_VISIT_CENTS[m]);
    assert.equal(visitCharge([air(2, m)], "good").totalCents, BASE_VISIT_CENTS[m] + EXTRA_FILTER_CENTS[m]);
  }
  assert.deepEqual(BASE_VISIT_CENTS, { 8: 5300, 11: 5500, 13: 5900 });
  assert.equal(visitName([air(1, 11)], "good"), "Essential");
  assert.equal(visitName([air(1, 11), air(1, 8)], "good"), "Signature");
  assert.equal(visitName([air(1, 11)], "best"), "Reserve");
  assert.equal(visitCharge([air(1, 11)], "best").totalCents, 10500, "Reserve keeps its own price");
});

test("Reserve covers four filters", () => {
  assert.equal(visitCharge([air(4, 13)], "best").totalCents, 11500);
  assert.equal(visitCharge([air(5, 13)], "best").totalCents, 11500 + 1600);
});

test("thicker filters and water filters add to the visit", () => {
  assert.equal(visitCharge([air(1, 11, 2)], "good").totalCents, 5500 + 600);
  assert.equal(visitCharge([air(1, 11, 4)], "good").totalCents, 5500 + 1700);
  assert.equal(visitCharge([air(2, 11, 5)], "good").totalCents, 6900 + 2 * 4700);
  assert.equal(visitCharge([air(2, 11), { quantity: 1, unitPriceCents: 1999 }], "good").totalCents, 6900 + 1699);
});

test("filters due the same day share one visit price", () => {
  const f = (id: string, nextShipOn: string): SubscribedFilter => ({
    id,
    label: id,
    product: "20 × 25 × 1",
    sku: "X",
    quantity: 1,
    unitPriceCents: 1099,
    merv: 11,
    depthIn: 1,
    ratedDays: 90,
    intervalDays: 90,
    installedOn: "2026-12-01",
    nextShipOn,
    paused: false,
    plan: "good",
  });
  const home = (filters: SubscribedFilter[]): Location => ({
    id: "h",
    name: "Home",
    address: "",
    kind: "home",
    handService: true,
    filters,
  });
  const same = home([f("a", "2027-01-10"), f("b", "2027-01-10")]);
  assert.deepEqual(nextCharge(same, same.filters[0]), { name: "Signature", filters: 2, totalCents: 6900 });
  assert.equal(dayCharge(same.filters), 6900);
  assert.equal(dueWithin([same], "2027-01-01", 90), 6900);
  assert.equal(dueWithin([same], "2027-01-01", 99), 2 * 6900, "the repeat visit counts too");
  const apart = home([f("a", "2027-01-10"), f("b", "2027-02-10")]);
  assert.deepEqual(nextCharge(apart, apart.filters[0]), { name: "Essential", filters: 1, totalCents: 5500 });
  assert.equal(dueWithin([apart], "2027-01-01", 90), 2 * 5500, "one filter a visit is Essential");
});

test("setPlan switches plan and rejects unknown plans", () => {
  const f: SubscribedFilter = {
    id: "a",
    label: "Furnace",
    product: "20 × 25 × 1",
    sku: "X",
    quantity: 1,
    unitPriceCents: 1099,
    ratedDays: 90,
    intervalDays: 90,
    installedOn: "2026-12-01",
    nextShipOn: addDays("2026-12-01", 83),
    paused: false,
    plan: "value",
  };
  const inArea = { handService: true };
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "best" }, "2026-12-16", inArea).plan, "best");
  // Untrusted input (e.g. a form post) must not set an arbitrary plan.
  const bad = { type: "setPlan", id: "a", plan: "platinum" } as unknown as Parameters<typeof applyAction>[1];
  assert.equal(applyAction(f, bad, "2026-12-16", inArea), f);
  assert.equal(isPlanId("good"), true);
  assert.equal(isPlanId("GOOD"), false);
});

test("Essential, Signature and Reserve visits need the service area", () => {
  const f: SubscribedFilter = {
    id: "a",
    label: "Furnace",
    product: "20 × 25 × 1",
    sku: "X",
    quantity: 1,
    unitPriceCents: 1099,
    ratedDays: 90,
    intervalDays: 90,
    installedOn: "2026-12-01",
    nextShipOn: "2027-02-22",
    paused: false,
    plan: "value",
  };
  const outside = { handService: false };
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "good" }, "2026-12-16", outside), f);
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "best" }, "2026-12-16"), f, "no context means outside");
  for (const id of ["value", "good", "best"] as const) assert.equal(planAllowed(id, outside), false, id);
  assert.equal(planAllowed("value", { handService: true }), false, "we no longer ship, so nobody can choose it");
});

test("a filter with no plan is never scheduled or charged, and starts when a plan is chosen", () => {
  const f: SubscribedFilter = {
    id: "a",
    label: "Fridge",
    product: "EDR1RXD1",
    sku: "X",
    quantity: 1,
    unitPriceCents: 1999,
    ratedDays: 180,
    intervalDays: 180,
    installedOn: "2026-01-01",
    nextShipOn: "2026-06-23",
    paused: false,
    plan: "value",
  };
  const home: Location = { id: "h", name: "Home", address: "", kind: "home", handService: true, filters: [f] };
  assert.deepEqual(upcomingVisits([home]), []);
  assert.equal(nextCharge(home, f).totalCents, 0);
  assert.equal(dueWithin([home], "2026-06-01", 90), 0);
  const chosen = applyAction(f, { type: "setPlan", id: "a", plan: "good" }, "2026-12-16", { handService: true });
  assert.deepEqual([chosen.plan, chosen.nextShipOn], ["good", "2026-12-16"], "a past date moves to today");
});

test("service area: 25 miles of Dayton or Springfield, Ohio, by ZIP", () => {
  assert.equal(inServiceArea("45402"), true); // downtown Dayton
  assert.equal(inServiceArea("45502"), true); // Springfield
  assert.equal(inServiceArea("45385-1234"), true); // Xenia, ZIP+4
  assert.equal(inServiceArea("43215"), false); // Columbus, about 45 mi
  assert.equal(inServiceArea("45202"), false); // Cincinnati, about 47 mi
  assert.equal(inServiceArea("97214"), false); // Portland, OR
  assert.equal(inServiceArea(""), false);
  assert.equal(inServiceArea("4540"), false);
  assert.equal(inServiceArea(null), false);
});

test("Industrial service covers up to 100 air filters a site, and other filters don't count", () => {
  assert.equal(industrialFits([air(100, 8, 2)]), true);
  assert.equal(industrialFits([air(60, 8), air(41, 8)]), false);
  assert.equal(industrialFits([air(100, 8), { quantity: 40, unitPriceCents: 1000 }]), true);
});

test("Industrial service: priced per visit, only at business sites in the area", () => {
  assert.equal(industrialVisitCharge([air(10, 8, 2)]).totalCents, 27900);
  assert.equal(industrialVisitCharge([air(11, 8, 2)]).totalCents, 64900);
  assert.equal(industrialVisitCharge([air(100, 8, 2)]).totalCents, 185000);
  assert.equal(industrialVisitCharge([air(4, 8, 2), { quantity: 1, unitPriceCents: 1000 }]).totalCents, 27900 + 850);
  // At an industrial site every filter is on the industrial plan and nothing else.
  for (const id of ["value", "good", "best"] as const)
    assert.equal(planAllowed(id, { handService: true, industrial: true }), false);
  assert.equal(planAllowed("industrial", { handService: true, industrial: true }), true);
  // Nobody picks industrial per filter.
  assert.equal(planAllowed("industrial", { handService: true }), false);

  const f: SubscribedFilter = {
    id: "a",
    label: "Ice machine",
    product: "i2000",
    sku: "X",
    quantity: 1,
    unitPriceCents: 11999,
    ratedDays: 180,
    intervalDays: 180,
    installedOn: "2026-12-01",
    nextShipOn: "2027-05-23",
    paused: false,
    plan: "best",
  };
  const site: Location = { id: "s", name: "Diner", address: "", kind: "business", handService: true, filters: [f] };
  const on = setIndustrialService(site, true);
  assert.equal(on.industrialService, true);
  assert.equal(on.filters[0].plan, "industrial");
  const off = setIndustrialService(on, false);
  assert.equal(off.filters[0].plan, "value");
  assert.equal(setIndustrialService({ ...site, kind: "home" }, true).industrialService, undefined, "homes can't");
  assert.equal(
    setIndustrialService({ ...site, handService: false }, true).industrialService,
    undefined,
    "outside area can't",
  );
  // A forged per-filter plan change can't leave industrial while the contract is on.
  assert.equal(
    applyAction(on.filters[0], { type: "setPlan", id: "a", plan: "value" }, "2026-12-16", {
      handService: true,
      industrial: true,
    }),
    on.filters[0],
  );
});
