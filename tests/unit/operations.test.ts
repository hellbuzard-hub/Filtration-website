import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildSchedule,
  chargeState,
  stopKey,
  type ChargeState,
  type DueFilter,
  type StopPlace,
} from "@/lib/operations/schedule";
import { addDays } from "@/lib/subscriptions/schedule";

const TODAY = "2026-12-18";
const place = (name: string, postalCode: string, kind: StopPlace["kind"] = "home"): StopPlace => ({
  name,
  kind,
  address: `1 Main St, Somewhere, OH ${postalCode}`,
  postalCode,
  customer: "test@example.com",
});
const places = new Map<string, StopPlace>([
  ["dayton", place("Dayton home", "45402-1234")],
  ["columbus", place("Columbus office", "43215", "business")],
  ["diner", place("Springfield diner", "45502", "business")],
]);
let n = 0;
const due = (locationId: string, dueOn: string, plan: DueFilter["plan"], label = `Filter ${++n}`): DueFilter => ({
  subscriptionId: `s${++n}`,
  locationId,
  dueOn,
  plan,
  label,
  product: "Filter",
  sku: "PF-1",
  quantity: 1,
});
const build = (filters: DueFilter[], charges = new Map<string, ChargeState>()) =>
  buildSchedule({ filters, places, charges, today: TODAY, horizonDays: 14 });

test("one stop per location and date, days in order, overdue first", () => {
  const s = build([
    due("dayton", addDays(TODAY, 3), "best", "Furnace"),
    due("dayton", addDays(TODAY, 3), "good", "Fridge"),
    due("diner", TODAY, "industrial"),
    due("columbus", addDays(TODAY, -2), "value"),
    due("dayton", addDays(TODAY, 15), "best"),
  ]);
  assert.deepEqual(
    s.days.map((d) => [d.date, d.overdue, d.stops.length]),
    [
      [addDays(TODAY, -2), true, 1],
      [TODAY, false, 1],
      [addDays(TODAY, 3), false, 1],
    ],
  );
  const dayton = s.days[2].stops[0];
  assert.equal(dayton.key, stopKey("dayton", addDays(TODAY, 3)));
  assert.deepEqual(dayton.kinds, ["delivery", "replacement"]);
  assert.deepEqual(
    dayton.filters.map((f) => f.label),
    ["Fridge", "Furnace"],
  );
  assert.equal(s.through, addDays(TODAY, 14));
});

test("filters due after the window are left out", () => {
  assert.equal(build([due("dayton", addDays(TODAY, 15), "best")]).days.length, 0);
  assert.equal(build([due("dayton", addDays(TODAY, 14), "best")]).days.length, 1);
});

test("counts stops at an address apart from shipping", () => {
  const s = build([
    due("columbus", TODAY, "value"),
    due("dayton", TODAY, "value"),
    due("dayton", TODAY, "best"),
    due("diner", TODAY, "industrial"),
  ]);
  assert.equal(s.inPersonStops, 2);
  assert.deepEqual(s.stopsByKind, { ship: 2, delivery: 0, replacement: 1, service: 1 });
});

test("warns when an in-person job is outside the service area, ZIP+4 included", () => {
  const s = build([due("columbus", TODAY, "best"), due("dayton", TODAY, "good")]);
  const [columbus, dayton] = [...s.days[0].stops].sort((a, b) => a.place.name.localeCompare(b.place.name));
  assert.match(columbus.warnings.join(), /Outside the local service area/);
  assert.deepEqual(dayton.warnings, []);
  assert.deepEqual(build([due("columbus", TODAY, "value")]).days[0].stops[0].warnings, []);
});

test("shows the renewal charge for the stop and warns when it isn't paid", () => {
  const key = stopKey("dayton", TODAY);
  const charges = new Map<string, ChargeState>([[key, "failed"]]);
  const stop = build([due("dayton", TODAY, "good")], charges).days[0].stops[0];
  assert.equal(stop.charge, "failed");
  assert.match(stop.warnings.join(), /declined/);
  assert.equal(build([due("dayton", TODAY, "good")]).days[0].stops[0].charge, "not-charged");
});

test("skips filters whose location is missing", () => {
  assert.equal(build([due("nowhere", TODAY, "good")]).days.length, 0);
});

test("maps order rows to charge states, review first", () => {
  assert.equal(chargeState({ status: "PAID", needsReview: true }), "review");
  assert.equal(chargeState({ status: "PAID", needsReview: false }), "paid");
  assert.equal(chargeState({ status: "PAYMENT_FAILED", needsReview: false }), "failed");
  assert.equal(chargeState({ status: "PENDING", needsReview: false }), "pending");
  assert.equal(chargeState({ status: "CANCELLED", needsReview: false }), "not-charged");
});
