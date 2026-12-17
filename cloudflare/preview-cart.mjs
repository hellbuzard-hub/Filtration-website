import assert from "node:assert/strict";
import test from "node:test";

// Only the disposable Wrangler preview started by CI. No checkout, credentials or external endpoints.
const origin = "http://localhost:8787";
const sku = "PF-AF-16X25X1-M13";
const price = (quantity, requestOrigin = origin) =>
  fetch(origin + "/api/cart/price", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", Origin: requestOrigin },
    body: JSON.stringify({
      items: [
        { sku, quantity, mode: "once", unitCents: 1 },
        { sku: "PF-NOPE-1", quantity: 1, mode: "once" },
      ],
    }),
  });

test("the Worker prices repeated cart requests from PostgreSQL", async () => {
  const totals = [];
  for (const quantity of [1, 2, 1]) {
    const response = await price(quantity);
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    const cart = await response.json();
    assert.ok(cart.removed.includes("PF-NOPE-1"));
    assert.ok(Number.isSafeInteger(cart.subtotalCents) && cart.subtotalCents > quantity);
    totals.push(cart.subtotalCents);
  }
  assert.equal(totals[1], totals[0] * 2);
  assert.equal(totals[2], totals[0]);
});

test("the Worker rejects cross-origin price requests", async () => {
  const response = await price(1, "https://different.example");
  assert.equal(response.status, 403);
  await response.body?.cancel();
});
