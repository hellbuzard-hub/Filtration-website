import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDays,
  applyAction,
  daysBetween,
  defaultShipOn,
  dueOn,
  lifeUsed,
  shipmentsWithin,
  status,
  upcomingShipments,
  type SubscribedFilter,
} from "@/lib/subscriptions/schedule";

const TODAY = "2026-12-16";
const base: SubscribedFilter = {
  id: "a",
  label: "Kitchen fridge",
  product: "Fridge filter",
  sku: "PF-1",
  quantity: 1,
  unitPriceCents: 4000,
  ratedDays: 180,
  intervalDays: 180,
  installedOn: addDays(TODAY, -100),
  nextShipOn: addDays(TODAY, 73),
  paused: false,
  plan: "value",
};

test("date helpers are timezone-safe", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(daysBetween("2026-03-07", "2026-03-09"), 2); // spans a US DST change
});

test("due date, life used and status", () => {
  assert.equal(dueOn(base), addDays(TODAY, 80));
  assert.equal(Math.round(lifeUsed(base, TODAY) * 100), 56);
  assert.equal(status(base, TODAY), "ok");
  assert.equal(status({ ...base, installedOn: addDays(TODAY, -170) }, TODAY), "due-soon");
  assert.equal(status({ ...base, installedOn: addDays(TODAY, -200) }, TODAY), "overdue");
  assert.equal(status({ ...base, paused: true }, TODAY), "paused");
  assert.equal(lifeUsed({ ...base, installedOn: addDays(TODAY, -999) }, TODAY), 1);
});

test("default shipment is a week before due, never in the past", () => {
  assert.equal(defaultShipOn(base, TODAY), addDays(TODAY, 73));
  assert.equal(defaultShipOn({ ...base, installedOn: addDays(TODAY, -178) }, TODAY), TODAY);
});

test("skip pushes the next shipment back one interval", () => {
  assert.equal(applyAction(base, { type: "skip", id: "a" }, TODAY).nextShipOn, addDays(TODAY, 253));
});

test("ship now, pause and resume", () => {
  assert.equal(applyAction(base, { type: "shipNow", id: "a" }, TODAY).nextShipOn, TODAY);
  const paused = applyAction(base, { type: "pause", id: "a" }, TODAY);
  assert.equal(paused.paused, true);
  assert.equal(paused.nextShipOn, null);
  assert.equal(applyAction(paused, { type: "skip", id: "a" }, TODAY), paused);
  assert.equal(applyAction(paused, { type: "resume", id: "a" }, TODAY).nextShipOn, addDays(TODAY, 73));
});

test("changing the interval reschedules; unknown intervals and quantities are ignored", () => {
  assert.equal(applyAction(base, { type: "setInterval", id: "a", intervalDays: 90 }, TODAY).nextShipOn, TODAY);
  assert.equal(applyAction(base, { type: "setInterval", id: "a", intervalDays: 45 }, TODAY), base);
  assert.equal(applyAction(base, { type: "setQuantity", id: "a", quantity: 0 }, TODAY), base);
  assert.equal(applyAction(base, { type: "setQuantity", id: "a", quantity: 2.5 }, TODAY), base);
  assert.equal(applyAction(base, { type: "setQuantity", id: "a", quantity: 48 }, TODAY).quantity, 48);
  assert.equal(applyAction(base, { type: "skip", id: "other" }, TODAY), base);
});

test("upcoming shipments group by date and location, soonest first, excluding paused", () => {
  const b = { ...base, id: "b" };
  const c = { ...base, id: "c", nextShipOn: addDays(TODAY, 5) };
  const d = { ...base, id: "d", paused: true, nextShipOn: null };
  const out = upcomingShipments([
    { id: "home", name: "Home", address: "", kind: "home", handService: false, filters: [base, b, c, d] },
  ]);
  assert.deepEqual(
    out.map((s) => [s.date, s.items.length]),
    [
      [addDays(TODAY, 5), 1],
      [addDays(TODAY, 73), 2],
    ],
  );
});

test("shipments within a window repeat each filter at its interval and keep shared dates together", () => {
  const monthly = { ...base, id: "monthly", intervalDays: 30, nextShipOn: addDays(TODAY, 10) };
  const yearly = { ...base, id: "yearly", intervalDays: 365, nextShipOn: addDays(TODAY, 40) };
  const lastDay = { ...base, id: "last day", nextShipOn: addDays(TODAY, 90) };
  const tooLate = { ...base, id: "too late", nextShipOn: addDays(TODAY, 91) };
  const paused = { ...base, id: "paused", paused: true, nextShipOn: null };
  const filters = [monthly, yearly, lastDay, tooLate, paused];
  const out = shipmentsWithin(
    [{ id: "home", name: "Home", address: "", kind: "home", handService: false, filters }],
    TODAY,
    90,
  );
  assert.deepEqual(
    out.map((s) => [s.date, s.items.map((i) => i.filter.id)]),
    [
      [addDays(TODAY, 10), ["monthly"]],
      [addDays(TODAY, 40), ["monthly", "yearly"]],
      [addDays(TODAY, 70), ["monthly"]],
      [addDays(TODAY, 90), ["last day"]],
    ],
  );
});
