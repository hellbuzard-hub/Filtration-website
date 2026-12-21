import { test } from "node:test";
import assert from "node:assert/strict";
import {
  dueShipments,
  lateBooking,
  MAX_ATTEMPTS,
  periodFromServiceKey,
  renewalDraft,
  serviceDraft,
  serviceDueOn,
  serviceKey,
  shouldRetry,
  withoutSubscription,
  type DueItem,
  type DueShipment,
} from "@/lib/billing/rules";
import { FLAT_SHIPPING_CENTS, FREE_SHIPPING_MIN_CENTS, shippingCents } from "@/lib/cart/shipping";
import { checkoutRequestSchema } from "@/lib/cart/pricing";
import {
  checkoutExpiresAt,
  EXPIRY_MARGIN_SECONDS,
  STRIPE_MAX_EXPIRY_SECONDS,
  STRIPE_MIN_EXPIRY_SECONDS,
} from "@/lib/checkout/expiry";
import { cardExpiry, cardLabel } from "@/lib/payments/card-label";
import { declineMessage } from "@/lib/payments/decline";
import { INDUSTRIAL_SERVICE, visitCharge } from "@/lib/subscriptions/plans";
import { addMonths, afterShipment, defaultShipOn } from "@/lib/subscriptions/schedule";

const item = (over: Partial<DueItem> = {}): DueItem => ({
  subscriptionId: "sub1",
  locationId: "loc1",
  variantId: "var1",
  sku: "PF-AF-20X25X1-M11",
  name: "Pleated air filter, MERV 11, 20 × 25 × 1",
  nextShipOn: "2026-12-10",
  plan: "value",
  quantity: 1,
  listCents: 2000,
  ...over,
});

test("shipping: free with a subscription or from $49, flat otherwise", () => {
  assert.equal(shippingCents(0, false), 0);
  assert.equal(shippingCents(1999, false), FLAT_SHIPPING_CENTS);
  assert.equal(shippingCents(1999, true), 0);
  assert.equal(shippingCents(FREE_SHIPPING_MIN_CENTS - 1, false), FLAT_SHIPPING_CENTS);
  assert.equal(shippingCents(FREE_SHIPPING_MIN_CENTS, false), 0);
});

test("checkout request: needs the total shown, takes no prices", () => {
  const base = { items: [{ sku: "pf-ro-set3", quantity: 1, mode: "once" }] };
  assert.equal(checkoutRequestSchema.safeParse(base).success, false);
  const ok = checkoutRequestSchema.safeParse({ ...base, expectedTotalCents: 4298, unitCents: 1 });
  assert.equal(ok.success, true);
  assert.equal(ok.data?.items[0].sku, "PF-RO-SET3");
  assert.equal("unitCents" in (ok.data ?? {}), false);
  assert.equal(checkoutRequestSchema.safeParse({ ...base, expectedTotalCents: -1 }).success, false);
  assert.equal(checkoutRequestSchema.safeParse({ ...base, expectedTotalCents: 1, locationId: "../x" }).success, false);
});

test("addMonths keeps the day, or the month's last day", () => {
  assert.equal(addMonths("2026-12-16", 1), "2027-01-16");
  assert.equal(addMonths("2027-01-31", 1), "2027-02-28");
  assert.equal(addMonths("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonths("2027-01-31", 2), "2027-03-31");
  assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
  assert.equal(addMonths("2026-12-16", 0), "2026-12-16");
});

test("after a shipment, the next ships one interval later and a week before it's due", () => {
  const next = afterShipment("2026-12-16", 90);
  assert.deepEqual(next, { installedOn: "2026-12-23", nextShipOn: "2027-03-16" });
  // Same rule the hub uses for new filters: ship a week before due.
  assert.equal(defaultShipOn({ installedOn: next.installedOn, intervalDays: 90 }, "2026-12-16"), next.nextShipOn);
});

test("due subscriptions group into one shipment per location and date", () => {
  const groups = dueShipments(
    [
      item({ subscriptionId: "a" }),
      item({ subscriptionId: "b" }),
      item({ subscriptionId: "c", nextShipOn: "2026-12-12" }),
      item({ subscriptionId: "d", locationId: "loc2" }),
      item({ subscriptionId: "e", nextShipOn: "2026-12-17" }), // not due yet
    ],
    "2026-12-16",
  );
  assert.deepEqual(
    groups.map((g) => [g.key, g.items.map((i) => i.subscriptionId)]),
    [
      ["renewal:loc1:2026-12-10", ["a", "b"]],
      ["renewal:loc2:2026-12-10", ["d"]],
      ["renewal:loc1:2026-12-12", ["c"]],
    ],
  );
});

test("renewals charge each plan's price and visit fees, with free shipping", () => {
  const [shipment] = dueShipments(
    [
      item({ subscriptionId: "v", plan: "value", quantity: 2, listCents: 2000 }),
      item({ subscriptionId: "b", plan: "best", quantity: 6, listCents: 1000 }),
    ],
    "2026-12-16",
  );
  const d = renewalDraft(shipment);
  // Value: 15% off, no fee. Best: 20% off, $19.99 visit covers 4, $2.50 each after.
  assert.deepEqual(
    d.lines.map((l) => [l.unitCents, l.quantity, l.serviceCents, l.totalCents]),
    [
      [1700, 2, 0, 3400],
      [800, 6, 1999 + 2 * 250, 4800 + 2499],
    ],
  );
  assert.equal(d.subtotalCents, 3400 + 4800);
  assert.equal(d.serviceCents, 2499);
  assert.equal(d.totalCents, 3400 + 4800 + 2499);
});

/** One visit: the plan and quantity of each subscription due on it, named s0, s1 and so on. */
const visit = (...due: [DueItem["plan"], number][]): DueShipment => ({
  key: "renewal:loc1:2026-12-10",
  locationId: "loc1",
  shipOn: "2026-12-10",
  items: due.map(([plan, quantity], i) => item({ subscriptionId: `s${i}`, plan, quantity })),
});
const visitFee = (...due: [DueItem["plan"], number][]) => renewalDraft(visit(...due)).serviceCents;

test("a visit is charged once, however many subscriptions its filters are split across", () => {
  assert.equal(visitFee(["good", 2]), 599);
  assert.equal(visitFee(["good", 1], ["good", 1]), 599);
  assert.equal(visitFee(["best", 2]), 1999);
  assert.equal(visitFee(["best", 1], ["best", 1]), 1999);
});

test("the four installations a visit covers are counted across its subscriptions", () => {
  assert.equal(visitFee(["best", 5]), 1999 + 250);
  assert.equal(visitFee(["best", 4], ["best", 1]), 1999 + 250);
  assert.equal(visitFee(["best", 3], ["best", 3]), 1999 + 2 * 250);
});

test("when a technician comes, other filters on the visit add no fee of their own", () => {
  assert.equal(visitFee(["good", 1], ["best", 1]), 1999);
  // Handed over or shipped, not installed, so they don't use up the four.
  assert.equal(visitFee(["good", 3], ["best", 4]), 1999);
  assert.equal(visitFee(["value", 6], ["best", 4]), 1999);
});

test("filters due on another day or at another location are a visit of their own", () => {
  const shipments = dueShipments(
    [
      item({ subscriptionId: "a", plan: "best" }),
      item({ subscriptionId: "b", plan: "best", nextShipOn: "2026-12-12" }),
      item({ subscriptionId: "c", plan: "best", locationId: "loc2" }),
    ],
    "2026-12-16",
  );
  assert.deepEqual(
    shipments.map((s) => renewalDraft(s).serviceCents),
    [1999, 1999, 1999],
  );
});

test("a visit's lines add up to its total, in whatever order they come", () => {
  const due: [DueItem["plan"], number][] = [
    ["value", 2],
    ["best", 3],
    ["good", 1],
    ["best", 4],
  ];
  for (const order of [due, [...due].reverse()]) {
    const d = renewalDraft(visit(...order));
    assert.equal(d.serviceCents, 1999 + 3 * 250);
    assert.equal(
      d.lines.reduce((n, l) => n + l.totalCents, 0),
      d.totalCents,
    );
  }
});

test("the hub shows the same total for a visit as the renewal charges", () => {
  const shipment = visit(["best", 3], ["good", 1], ["best", 4], ["value", 2]);
  const shown = visitCharge(shipment.items.map((it) => ({ ...it, unitPriceCents: it.listCents })));
  const { subtotalCents, serviceCents, totalCents } = renewalDraft(shipment);
  assert.deepEqual(shown, { filtersCents: subtotalCents, serviceCents, totalCents });
});

test("a cancelled filter comes out of an unpaid shipment, and an empty one has nothing to send", () => {
  const [shipment] = dueShipments(
    [
      item({ subscriptionId: "v", plan: "value", quantity: 2, listCents: 2000 }),
      item({ subscriptionId: "b", plan: "best", quantity: 6, listCents: 1000 }),
    ],
    "2026-12-16",
  );
  const d = renewalDraft(shipment);
  const left = withoutSubscription(d.lines, "v");
  assert.deepEqual(
    left?.lines.map((l) => l.subscriptionId),
    ["b"],
  );
  assert.deepEqual(
    [left?.subtotalCents, left?.serviceCents, left?.totalCents],
    [4800, 2499, 4800 + 2499],
    "the same totals a shipment of only the Best filter would have",
  );
  assert.equal(left?.totalCents, renewalDraft({ ...shipment, items: shipment.items.slice(1) }).totalCents);
  assert.equal(withoutSubscription(d.lines, "other")?.totalCents, d.totalCents, "another filter's id changes nothing");
  assert.equal(withoutSubscription(withoutSubscription(d.lines, "v")!.lines, "b"), null);
  assert.equal(withoutSubscription(d.lines, "b", 699)?.totalCents, 3400 + 699, "shipping, if any, is kept");
});

test("an unpaid visit with one filter cancelled costs what the others would by themselves", () => {
  for (const shipment of [
    visit(["best", 1], ["best", 1]),
    visit(["best", 4], ["best", 2]),
    visit(["best", 1], ["good", 1], ["good", 1]),
    visit(["value", 2], ["good", 1], ["best", 6]),
  ]) {
    const { lines } = renewalDraft(shipment);
    for (const { subscriptionId } of shipment.items) {
      const others = shipment.items.filter((it) => it.subscriptionId !== subscriptionId);
      assert.deepEqual(withoutSubscription(lines, subscriptionId), renewalDraft({ ...shipment, items: others }));
    }
  }
});

/** A day's closed order, for the furnace filter only. */
const closedOrder = (status: string, needsReview = false) => ({
  status,
  needsReview,
  lines: [{ subscriptionId: "furnace" }],
});

test("a filter booked for a day after that day was charged goes out today instead", () => {
  assert.equal(lateBooking(closedOrder("PAID"), "upstairs"), "today");
  assert.equal(lateBooking(closedOrder("PAID", true), "upstairs"), "today");
  assert.equal(lateBooking(closedOrder("CANCELLED"), "upstairs"), "today");
});

test("a filter isn't charged twice for the same day, unless the first charge was refunded", () => {
  assert.equal(lateBooking(closedOrder("PAID"), "furnace"), "regular");
  assert.equal(lateBooking(closedOrder("REFUNDED"), "furnace"), "today");
});

test("a filter whose payment is held for review waits for a person", () => {
  assert.equal(lateBooking(closedOrder("PAID", true), "furnace"), "held");
  assert.equal(lateBooking(closedOrder("REFUNDED", true), "furnace"), "held");
});

test("industrial service bills monthly from the start date", () => {
  const off = { industrialService: false, serviceStartedOn: "2026-12-16", servicePaidMonths: 0 };
  assert.equal(serviceDueOn(off), null);
  const on = { ...off, industrialService: true };
  assert.equal(serviceDueOn(on), "2026-12-16");
  assert.equal(serviceDueOn({ ...on, servicePaidMonths: 2 }), "2027-02-16");
  assert.equal(serviceDueOn({ ...on, serviceStartedOn: null }), null);

  const d = serviceDraft("2027-01-31");
  assert.equal(d.totalCents, INDUSTRIAL_SERVICE.monthlyCents);
  assert.equal(d.lines[0].name, "Industrial service, January 31 to February 27");
  assert.equal(periodFromServiceKey(serviceKey("loc1", "2027-01-31")), "2027-01-31");
});

test("failed charges retry daily, at once with a new card, and stop after the limit", () => {
  const failed = { attempts: 1, lastAttemptOn: "2026-12-15", lastPaymentMethodId: "pm_1" };
  assert.equal(shouldRetry(failed, "pm_1", "2026-12-16"), true);
  assert.equal(shouldRetry({ ...failed, lastAttemptOn: "2026-12-16" }, "pm_1", "2026-12-16"), false);
  assert.equal(shouldRetry({ ...failed, lastAttemptOn: "2026-12-16" }, "pm_2", "2026-12-16"), true);
  assert.equal(shouldRetry({ ...failed, attempts: MAX_ATTEMPTS }, "pm_1", "2026-12-16"), false);
  assert.equal(shouldRetry({ ...failed, attempts: MAX_ATTEMPTS }, "pm_2", "2026-12-16"), true);
  assert.equal(shouldRetry(failed, null, "2026-12-16"), false);
  // Never charged because no card was on file: tried as soon as one is added.
  assert.equal(
    shouldRetry({ attempts: 0, lastAttemptOn: "2026-12-16", lastPaymentMethodId: null }, "pm_1", "2026-12-16"),
    true,
  );
});

test("decline messages are customer-safe", () => {
  assert.match(
    declineMessage({ type: "card_error", code: "card_declined", message: "Your card was declined." }),
    /^Your card was declined\. Update/,
  );
  assert.match(declineMessage({ code: "authentication_required" }), /confirm this payment/);
  assert.match(declineMessage({ type: "card_error", code: "expired_card", message: "x" }), /expired/);
  // Non-card errors never show Stripe's text.
  const internal = declineMessage({ type: "invalid_request_error", message: "No such PaymentMethod: 'pm_123'" });
  assert.equal(internal.includes("pm_123"), false);
  assert.match(declineMessage(null), /declined/);
});

test("cards are named by brand and last four digits", () => {
  assert.equal(cardLabel({ brand: "visa", last4: "4242" }), "Visa ending in 4242");
  assert.equal(cardLabel({ brand: "amex", last4: "0005" }), "American Express ending in 0005");
  assert.equal(cardLabel({ brand: "something-new", last4: "1111" }), "Card ending in 1111");
  assert.equal(cardExpiry({ expMonth: 8, expYear: 2030 }), "expires 08/2030");
});

test("checkout sessions expire inside Stripe's window, with room for clock drift and request time", () => {
  const now = Date.parse("2026-12-17T15:00:00.400Z");
  const lead = checkoutExpiresAt(now) - Math.floor(now / 1000);
  assert.equal(lead, 35 * 60);
  // Stripe measures from when the request arrives: still over 30 minutes even if
  // it arrives up to the margin later, or Stripe's clock runs that far ahead.
  assert.ok(lead - EXPIRY_MARGIN_SECONDS >= STRIPE_MIN_EXPIRY_SECONDS);
  assert.ok(EXPIRY_MARGIN_SECONDS >= 60);
  assert.ok(lead + EXPIRY_MARGIN_SECONDS <= STRIPE_MAX_EXPIRY_SECONDS);
  assert.ok(Number.isInteger(checkoutExpiresAt(now)));
});
