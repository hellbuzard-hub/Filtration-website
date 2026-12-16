import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryCharge, PLANS, isPlanId } from "@/lib/subscriptions/plans";
import { inServiceArea } from "@/lib/service-area";
import { addDays, applyAction, type SubscribedFilter } from "@/lib/subscriptions/schedule";

test("plans step up in price and service, Value to Best", () => {
  assert.deepEqual(PLANS.map((p) => p.id), ["value", "good", "best"]);
  const totals = PLANS.map((p) => deliveryCharge(1099, 2, p.id).totalCents);
  assert.ok(totals[0] < totals[1] && totals[1] < totals[2], `totals ${totals}`);
});

test("Value is the discounted filter price with free shipping", () => {
  assert.deepEqual(deliveryCharge(1099, 2, "value"), { filtersCents: 934 * 2, serviceCents: 0, totalCents: 1868 });
});

test("Good adds one hand-delivery fee per delivery, whatever the quantity", () => {
  assert.equal(deliveryCharge(1099, 1, "good").serviceCents, 599);
  assert.equal(deliveryCharge(1099, 40, "good").serviceCents, 599);
});

test("Best charges a visit fee, plus installation above four filters", () => {
  const one = deliveryCharge(1099, 1, "best");
  assert.equal(one.filtersCents, 879); // 20% off
  assert.equal(one.serviceCents, 1999);
  assert.equal(deliveryCharge(1099, 4, "best").serviceCents, 1999);
  assert.equal(deliveryCharge(1099, 48, "best").serviceCents, 1999 + 44 * 250);
});

test("setPlan switches plan and rejects unknown plans", () => {
  const f: SubscribedFilter = {
    id: "a", label: "Furnace", product: "20 × 25 × 1", sku: "X", quantity: 1, unitPriceCents: 1099,
    ratedDays: 90, intervalDays: 90, installedOn: "2026-12-01", nextShipOn: addDays("2026-12-01", 83), paused: false, plan: "value",
  };
  const inArea = { handService: true };
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "best" }, "2026-12-16", inArea).plan, "best");
  // Untrusted input (e.g. a form post) must not set an arbitrary plan.
  const bad = { type: "setPlan", id: "a", plan: "platinum" } as unknown as Parameters<typeof applyAction>[1];
  assert.equal(applyAction(f, bad, "2026-12-16", inArea), f);
  assert.equal(isPlanId("good"), true);
  assert.equal(isPlanId("GOOD"), false);
});

test("hand delivery and replacement need the service area", () => {
  const f: SubscribedFilter = {
    id: "a", label: "Furnace", product: "20 × 25 × 1", sku: "X", quantity: 1, unitPriceCents: 1099,
    ratedDays: 90, intervalDays: 90, installedOn: "2026-12-01", nextShipOn: "2027-02-22", paused: false, plan: "value",
  };
  const outside = { handService: false };
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "good" }, "2026-12-16", outside), f);
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "best" }, "2026-12-16"), f, "no context means outside");
  const back = applyAction({ ...f, plan: "best" }, { type: "setPlan", id: "a", plan: "value" }, "2026-12-16", outside);
  assert.equal(back.plan, "value", "anyone can move down to Value");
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
