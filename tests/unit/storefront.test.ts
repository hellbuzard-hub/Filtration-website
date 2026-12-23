import { test } from "node:test";
import assert from "node:assert/strict";
import { applianceHint, parseQuery } from "@/lib/catalog/query";
import { placeCategory, CATEGORY_IDS } from "@/lib/catalog/divisions";
import { intervalLabel, intervalText } from "@/lib/subscriptions/schedule";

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
