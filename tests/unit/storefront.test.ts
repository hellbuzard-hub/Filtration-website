import { test } from "node:test";
import assert from "node:assert/strict";
import { applianceHint, parseQuery } from "@/lib/catalog/query";
import { placeCategory, CATEGORY_IDS } from "@/lib/catalog/divisions";
import { intervalLabel, intervalText } from "@/lib/subscriptions/schedule";
import { cartRequestSchema, MAX_LINE_QTY, normalizeItems, unitPriceCents } from "@/lib/cart/pricing";
import { cartReducer, type CartLine } from "@/components/cart/cart-store";

test("sizes parse in the ways people type them", () => {
  const expected = { kind: "size", width: 20, height: 25, depth: 1 };
  for (const q of [
    "20x25x1",
    "20 x 25 x 1",
    "20×25×1",
    "25x20x1",
    "20 X 25 X 1 in",
    "20*25*1",
    "19.75 x 24.75 x 0.75",
  ]) {
    assert.deepEqual(parseQuery(q), expected, q);
  }
  assert.deepEqual(parseQuery("16x25"), { kind: "size", width: 16, height: 25, depth: undefined });
});

test("things that aren't air filter sizes are searched as text", () => {
  assert.equal(parseQuery("10 x 4.5")?.kind, "text"); // a Big Blue cartridge
  assert.equal(parseQuery("2x3x1")?.kind, "text");
  assert.equal(parseQuery("20x25x12")?.kind, "text");
  assert.equal(parseQuery("   "), null);
});

test("part numbers are compared without punctuation", () => {
  const q = parseQuery("da29-00020b");
  assert.equal(q?.kind, "text");
  assert.equal(q?.kind === "text" && q.code, "DA2900020B");
});

test("refrigerator model numbers hint at the brand, part numbers don't", () => {
  assert.equal(applianceHint("WRS325SDHZ")?.search, "whirlpool");
  assert.equal(applianceHint("GSS25GSHSS")?.search, "ge");
  assert.equal(applianceHint("RF28R7351SR")?.search, "samsung");
  assert.equal(applianceHint("LRMVS3006S")?.search, "lg");
  assert.equal(applianceHint("EDR1RXD1"), undefined);
  assert.equal(applianceHint("MWF"), undefined);
});

test("every category belongs to a division, and rated life reads naturally", () => {
  for (const c of CATEGORY_IDS) assert.ok(placeCategory(c), c);
  assert.equal(intervalText(90), "every 3 months");
  assert.equal(intervalText(180), "every 6 months");
  assert.equal(intervalText(365), "every year");
  assert.equal(intervalText(730), "every 2 years");
  assert.equal(intervalLabel(270), "Every 9 months");
});

test("subscriptions take the Value discount; one-time pays list", () => {
  assert.equal(unitPriceCents(1099, "once"), 1099);
  assert.equal(unitPriceCents(1099, "subscribe"), 934);
});

test("cart requests accept only SKU, quantity and mode", () => {
  const ok = cartRequestSchema.safeParse({
    items: [{ sku: "pf-af-20x25x1-m11", quantity: 2, mode: "once", priceCents: 1 }],
  });
  assert.ok(ok.success);
  assert.deepEqual(ok.data.items[0], { sku: "PF-AF-20X25X1-M11", quantity: 2, mode: "once" });
  for (const bad of [
    { sku: "X'; DROP", quantity: 1, mode: "once" },
    { sku: "PF-RO-SET3", quantity: 0, mode: "once" },
    { sku: "PF-RO-SET3", quantity: MAX_LINE_QTY + 1, mode: "once" },
    { sku: "PF-RO-SET3", quantity: 1, mode: "free" },
  ]) {
    assert.equal(cartRequestSchema.safeParse({ items: [bad] }).success, false, JSON.stringify(bad));
  }
});

test("duplicate lines merge and quantities are capped", () => {
  const merged = normalizeItems([
    { sku: "A1", quantity: 60, mode: "once" },
    { sku: "A1", quantity: 60, mode: "once" },
    { sku: "A1", quantity: 1, mode: "subscribe" },
  ]);
  assert.deepEqual(merged, [
    { sku: "A1", quantity: MAX_LINE_QTY, mode: "once" },
    { sku: "A1", quantity: 1, mode: "subscribe" },
  ]);
});

const line = (over: Partial<CartLine> = {}): CartLine => ({
  sku: "PF-RO-SET3",
  quantity: 1,
  mode: "once",
  slug: "ro-replacement-kit",
  productName: "RO replacement filter kit",
  variantName: "3-stage",
  intervalDays: 365,
  listCents: 3499,
  unitCents: 3499,
  ...over,
});

test("cart: adding the same SKU and mode adds to the quantity", () => {
  const s = cartReducer(cartReducer([], { type: "add", line: line() }), { type: "add", line: line({ quantity: 2 }) });
  assert.equal(s.length, 1);
  assert.equal(s[0].quantity, 3);
  const both = cartReducer(s, { type: "add", line: line({ mode: "subscribe", unitCents: 2974 }) });
  assert.equal(both.length, 2);
});

test("cart: switching mode reprices, and merges into an existing line", () => {
  const s = cartReducer([line()], {
    type: "setMode",
    sku: "PF-RO-SET3",
    mode: "once",
    to: "subscribe",
    unitCents: 2974,
  });
  assert.deepEqual([s[0].mode, s[0].unitCents], ["subscribe", 2974]);
  const two = [line({ quantity: 2 }), line({ mode: "subscribe", unitCents: 2974 })];
  const merged = cartReducer(two, {
    type: "setMode",
    sku: "PF-RO-SET3",
    mode: "once",
    to: "subscribe",
    unitCents: 2974,
  });
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quantity, 3);
});

test("cart: server prices replace the saved copy and unsold lines drop", () => {
  const s = cartReducer([line(), line({ sku: "GONE" })], {
    type: "sync",
    priced: [
      {
        sku: "PF-RO-SET3",
        quantity: 1,
        mode: "once",
        variantId: "cmro3stagekit0000000000000",
        slug: "ro-replacement-kit",
        productName: "RO replacement filter kit",
        variantName: "3-stage",
        intervalDays: 365,
        listCents: 3599,
        unitCents: 3599,
        lineCents: 3599,
      },
    ],
  });
  assert.equal(s.length, 1);
  assert.equal(s[0].unitCents, 3599);
});
