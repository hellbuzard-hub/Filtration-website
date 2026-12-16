import { test } from "node:test";
import assert from "node:assert/strict";
import { deliveryCharge, PLANS, isPlanId } from "@/lib/subscriptions/plans";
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
  assert.equal(applyAction(f, { type: "setPlan", id: "a", plan: "best" }, "2026-12-16").plan, "best");
  // Untrusted input (e.g. a form post) must not set an arbitrary plan.
  const bad = { type: "setPlan", id: "a", plan: "platinum" } as unknown as Parameters<typeof applyAction>[1];
  assert.equal(applyAction(f, bad, "2026-12-16"), f);
  assert.equal(isPlanId("good"), true);
  assert.equal(isPlanId("GOOD"), false);
});
