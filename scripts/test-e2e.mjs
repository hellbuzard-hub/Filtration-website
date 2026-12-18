// End-to-end check of the storefront and cart, checkout and payments,
// accounts, locations, the service area and the hub.
// Needs a freshly started server (npm start), a migrated and seeded database
// with the demo customer, and Playwright available to Node. The server keeps a
// verified webhook in memory, and the test starts by checking payments are off,
// so restart the server before running it again.
//   BASE_URL=http://localhost:3123 node scripts/test-e2e.mjs
// It registers a throwaway customer. Rate limits are counted in the database,
// so it clears them first: sign-up is limited to 5 a minute per IP.
// Payments run against stripe-mock (STRIPE_API_BASE): Stripe's hosted page is
// never loaded, and the test plays Stripe's part by sending signed webhooks.
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { config } from "dotenv";

// Playwright may be installed globally (CI sets NODE_PATH); CommonJS resolution honors that.
const { chromium } = createRequire(import.meta.url)("playwright");
config({ path: ".env.local", quiet: true });
config({ quiet: true });

const base = process.env.BASE_URL || "http://localhost:3123";
const demoEmail = process.env.SEED_DEMO_EMAIL;
const demoPassword = process.env.SEED_DEMO_PASSWORD;
const adminEmail = process.env.SEED_ADMIN_EMAIL;
const adminPassword = process.env.SEED_ADMIN_PASSWORD;
const dbUrl = (process.env.DATABASE_URL || "").replace(/\?.*$/, "");
if (!demoEmail || !demoPassword || !adminEmail || !adminPassword || !dbUrl) {
  throw new Error("Set DATABASE_URL, SEED_DEMO_EMAIL, SEED_DEMO_PASSWORD, SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD");
}
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const cronSecret = process.env.CRON_SECRET;
if (!webhookSecret || !cronSecret)
  throw new Error("Set STRIPE_WEBHOOK_SECRET and CRON_SECRET (payments use stripe-mock)");
const psql = (sql) => execFileSync("psql", [dbUrl, "-At", "-c", sql]).toString().trim();
const today = new Date().toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Stripe's webhook signature: HMAC-SHA256 of "timestamp.payload" with the endpoint secret.
let eventSeq = 0;
async function deliver(type, object, { id, secret = webhookSecret, livemode = false } = {}) {
  id ??= `evt_e2e_${Date.now()}_${++eventSeq}`;
  const payload = JSON.stringify({
    id,
    object: "event",
    type,
    api_version: "2026-11-18.endive",
    created: Math.floor(Date.now() / 1000),
    livemode,
    pending_webhooks: 1,
    request: { id: null, idempotency_key: null },
    data: { object },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  const res = await fetch(base + "/api/webhooks/stripe", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": `t=${t},v1=${v1}` },
    body: payload,
  });
  return { status: res.status, body: await res.json().catch(() => null), id };
}
const orderRow = (id) => {
  const [number, status, total, session, needsReview, locationId, pi, kind] = psql(
    `select number, status, "totalCents", coalesce("stripeCheckoutSessionId", ''), "needsReview", coalesce("locationId", ''), coalesce("stripePaymentIntentId", ''), kind from "Order" where id = '${id}'`,
  ).split("|");
  return { id, number, status, total: Number(total), session, needsReview, locationId, pi, kind };
};
const lastOrder = () => psql(`select id from "Order" order by "createdAt" desc limit 1`);
// What Stripe sends when a Checkout payment completes.
const paidSession = (o, extra = {}) => ({
  id: o.session,
  object: "checkout.session",
  mode: "payment",
  status: "complete",
  payment_status: "paid",
  amount_total: o.total,
  currency: "usd",
  metadata: { orderId: o.id },
  client_reference_id: o.id,
  payment_intent: `pi_e2e_${o.number}`,
  customer: o.customer ?? null,
  customer_details: { email: "buyer@example.com" },
  collected_information: {
    shipping_details: {
      name: "Pat Buyer",
      address: { line1: "1 Test Ave", line2: null, city: "Dayton", state: "OH", postal_code: "45402", country: "US" },
    },
  },
  ...extra,
});
const runBilling = async (secret) =>
  fetch(base + "/api/billing/run", {
    method: "POST",
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
const ok = (c, m) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("ok -", m);
};

(async () => {
  psql(`DELETE FROM "RateLimit"`);
  // Payments start unverified: the webhook test event has to be sent and arrive.
  psql(`DELETE FROM "WebhookCheck"`);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  p.on("console", (m) => m.type() === "error" && errors.push(`${p.url()}: ${m.text()}`));
  p.on("pageerror", (e) => errors.push(`${p.url()}: ${e.message}`));
  // Next.js keeps hidden copies of earlier pages mounted: only match visible elements.
  const v = (sel) => p.locator(sel).filter({ visible: true }).first();
  const atHub = (u) => u.pathname === "/account/subscriptions";

  // ─────────── Storefront ───────────
  const cards = () => p.locator("[data-testid=product-card]").filter({ visible: true });

  await p.goto(base + "/shop/water");
  await v("#fridge-title").waitFor();
  ok(
    (await p.locator("#fridge [data-testid=product-card]").count()) >= 20,
    "water division lists refrigerator filters",
  );

  await p.goto(base + "/find?q=20x25x1");
  await v("#results-title").waitFor();
  ok(
    (await cards().count()) === 3 && (await cards().first().innerText()).includes("20 × 25 × 1 in, MERV"),
    "find by size shows each MERV",
  );

  await p.goto(base + "/find?q=w10295370a");
  await v("#part-title").waitFor();
  ok(
    (await v("#part-title ~ ul a").getAttribute("href")) === "/products/fridge-filter-edr1rxd1",
    "find by cross-reference part number",
  );

  await p.goto(base + "/find?q=WRS325SDHZ");
  await v("#brand-title").waitFor();
  ok((await v("#brand-title").innerText()).includes("Whirlpool"), "fridge model number suggests that brand's filters");

  await p.goto(base + "/find?q=17x23x3");
  await v('[role=status]:has-text("No filters found")').waitFor();
  ok(true, "unknown size says so");

  await p.goto(base + "/products/pleated-air-filter-merv-8?sku=PF-AF-16X25X1-M8");
  await v("[data-testid=spec-plate]").waitFor();
  ok(
    (await v("[role=radio][aria-checked=true]").innerText()).includes("16 × 25"),
    "product page opens on the size from the link",
  );
  await v('a:has-text("MERV 13")').click();
  await p.waitForURL((u) => u.searchParams.get("sku") === "PF-AF-16X25X1-M13");
  await v('[data-testid=spec-plate]:has-text("PF-AF-16X25X1-M13")').waitFor();
  ok(true, "switching MERV keeps the size");

  const list = Number(psql('SELECT "priceCents" FROM "Variant" WHERE sku = \'PF-AF-16X25X1-M13\''));
  const sub = Math.round(list * 0.85);
  await v('[aria-label="One more"]').click();
  await v('button:has-text("Add to cart")').click();
  await v("[data-testid=cart-line]").waitFor();
  const money = (c) => "$" + (c / 100).toFixed(2);
  await p.waitForFunction(
    (t) => document.querySelector("[data-testid=cart-subtotal]")?.textContent === t,
    money(sub * 2),
  );
  ok(true, `cart opens with 2 on subscription at ${money(sub)} each`);
  await p.keyboard.press("Escape");

  await p.evaluate(() => {
    const k = "pureflow.cart.v1";
    const c = JSON.parse(localStorage.getItem(k));
    c[0].unitCents = 1;
    localStorage.setItem(k, JSON.stringify(c));
  });
  await p.reload();
  await v('[data-testid=cart-button][aria-label="Cart, 2 filters"]').waitFor();
  ok(true, "cart survives a reload");
  await v("[data-testid=cart-button]").click();
  await v('dialog [role=status]:has-text("is now")').waitFor();
  ok(
    (await v("[data-testid=cart-subtotal]").innerText()) === money(sub * 2),
    "an edited price in the browser is replaced by the server price",
  );

  const api = (data, headers = { origin: base }) => p.request.post(base + "/api/cart/price", { data, headers });
  const priced = await (
    await api({
      items: [
        { sku: "PF-AF-16X25X1-M13", quantity: 1, mode: "once", unitCents: 1 },
        { sku: "PF-NOPE-1", quantity: 1, mode: "once" },
      ],
    })
  ).json();
  ok(
    priced.subtotalCents === list && priced.removed.includes("PF-NOPE-1"),
    "price API uses database prices and drops unknown SKUs",
  );
  ok(
    (await api({ items: [{ sku: "PF-RO-SET3", quantity: 1, mode: "once" }] }, {})).status() === 403,
    "price API refuses cross-site requests",
  );
  ok(
    (await api({ items: [{ sku: "PF-RO-SET3", quantity: 1000, mode: "once" }] })).status() === 400,
    "price API refuses out-of-range quantities",
  );

  await v('dialog button:has-text("Remove")').click();
  await v('dialog :text("Your cart is empty")').waitFor();
  ok(true, "removing the last line empties the cart");
  await p.keyboard.press("Escape");

  // ─────────── Checkout and payments ───────────
  await p.route("https://checkout.stripe.com/**", (r) =>
    r.fulfill({ contentType: "text/html", body: "<title>Stripe test page</title><h1>Stripe test page</h1>" }),
  );
  const atStripe = (u) => u.hostname === "checkout.stripe.com";

  ok(
    (await fetch(base + "/api/webhooks/stripe", { method: "POST", body: "{}" })).status === 400,
    "webhook needs a signature",
  );
  ok(
    (await deliver("checkout.session.completed", {}, { secret: "whsec_not_the_real_secret" })).status === 400,
    "webhook with a wrong signature is refused",
  );

  // ── Payments open only after Stripe delivers the webhook test event ──
  const tryCheckout = () =>
    fetch(base + "/api/checkout", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ items: [{ sku: "PF-RO-SET3", quantity: 1, mode: "once" }], expectedTotalCents: 1 }),
    });
  const closed = await tryCheckout();
  ok(
    closed.status === 503 && (await closed.json()).error.startsWith("Online payment isn't switched on yet."),
    "checkout stays off until the webhook is verified",
  );
  const admin = await (await b.newContext()).newPage();
  await admin.goto(base + "/admin/payments");
  await admin.waitForURL((u) => u.pathname === "/account/login");
  await admin.locator("#f-email").fill(adminEmail);
  await admin.locator("#f-password").fill(adminPassword);
  await admin.locator("button[type=submit]").click();
  await admin.waitForURL((u) => u.pathname === "/admin/payments");
  const status = (label) =>
    admin.locator(`[data-testid="status-${label}"]`).filter({ visible: true }).first().innerText();
  ok(
    (await status("Secret key")) === "Accepted by Stripe" && (await status("Webhook")) === "Not verified",
    "admin sees the key accepted and the webhook not verified",
  );
  await admin.locator('button:has-text("Send a test event")').click();
  await admin.waitForURL((u) => u.searchParams.get("sent") === "1");
  const [nonce, testSession] = psql(
    `select nonce, "sessionId" from "WebhookCheck" where "verifiedAt" is null order by "createdAt" desc limit 1`,
  ).split("|");
  ok(nonce.length >= 32 && testSession.startsWith("cs_"), "the test event's session is made and expired on Stripe");
  const testEvent = (extra = {}) => ({
    id: testSession,
    object: "checkout.session",
    mode: "setup",
    status: "expired",
    metadata: { pureflowWebhookCheck: nonce },
    ...extra,
  });
  await deliver("payment_intent.succeeded", { id: "pi_e2e_unrelated", object: "payment_intent", metadata: {} });
  await deliver("checkout.session.expired", testEvent({ metadata: { pureflowWebhookCheck: "x".repeat(32) } }));
  await deliver("checkout.session.expired", testEvent({ mode: "payment" }));
  await deliver("checkout.session.expired", testEvent({ id: "cs_test_e2e_not_the_one" }));
  await deliver("checkout.session.expired", testEvent(), { livemode: true });
  await deliver("checkout.session.expired", testEvent(), { secret: "whsec_not_the_real_secret_000" });
  ok(
    (await tryCheckout()).status === 503 &&
      psql(`select count(*) from "WebhookCheck" where "verifiedAt" is not null`) === "0",
    "unrelated, mismatched, wrong-mode and unsigned events don't verify the webhook",
  );
  ok((await deliver("checkout.session.expired", testEvent())).status === 200, "Stripe delivers the test event");
  ok((await tryCheckout()).status === 409, "checkout opens once the test event arrives");
  await admin.reload();
  ok((await status("Webhook")).startsWith("Verified"), "admin sees the webhook verified");
  ok((await status("Checkout and saving cards")) === "On", "admin sees payments on");

  // ── Staff schedule prototype: admin only, and it only reads ──
  const scheduleState = () =>
    psql(
      `select count(*) || ':' || coalesce(md5(string_agg(id || coalesce("nextShipOn"::text, '') || status, ',' order by id)), '')` +
        ` from "Subscription"`,
    ) + psql(`select ':' || count(*) from "Order"`);
  const scheduleBefore = scheduleState();
  await admin.goto(base + "/admin/schedule");
  await admin.locator("[data-testid=schedule-in-person]").filter({ visible: true }).first().waitFor();
  const stopAt = (street) =>
    admin.locator("[data-testid=schedule-stop]").filter({ visible: true }).filter({ hasText: street });
  const stopText = async (street, id) => (await stopAt(street).locator(`[data-testid=${id}]`).innerText()).trim();
  ok(
    (await stopAt("1800 Industrial Way").count()) === 1 &&
      (await stopText("1800 Industrial Way", "schedule-jobs")) === "Ship" &&
      (await stopText("1800 Industrial Way", "schedule-area")) === "Outside the service area" &&
      (await stopAt("1800 Industrial Way").locator("[data-testid=schedule-warnings]").count()) === 0,
    "schedule lists the Columbus office as shipping only, with no warning",
  );
  ok(
    (await stopText("41 Alder Lane", "schedule-jobs")) === "Hand delivery" &&
      (await stopText("41 Alder Lane", "schedule-area")) === "In the service area" &&
      (await stopText("41 Alder Lane", "schedule-charge")) === "Not charged yet",
    "schedule lists the Kettering home as a hand delivery in the service area",
  );
  ok(
    (await stopText("220 North Limestone Street", "schedule-jobs")) === "Industrial service visit",
    "schedule lists the Springfield diner as an Industrial service visit",
  );
  ok(scheduleState() === scheduleBefore, "opening the schedule changes nothing in the database");
  await admin.close();
  // Checkout allows 10 tries a minute from one address; the rest of the test needs more.
  psql(`DELETE FROM "RateLimit"`);

  const m8 = Number(psql('SELECT "priceCents" FROM "Variant" WHERE sku = \'PF-AF-16X25X1-M8\''));
  await p.goto(base + "/products/pleated-air-filter-merv-8?sku=PF-AF-16X25X1-M8");
  await v('label:has-text("One time")').click();
  await v('button:has-text("Add to cart")').click();
  await v("[data-testid=cart-line]").waitFor();
  await v('dialog a:has-text("Checkout")').click();
  await p.waitForURL((u) => u.pathname === "/checkout");
  await p.waitForFunction(
    (t) => document.querySelector("[data-testid=checkout-total]")?.textContent === t,
    money(m8 + 699),
  );
  ok(true, "checkout adds $6.99 shipping under $49");
  await v('button:has-text("Pay")').click();
  await p.waitForURL(atStripe);
  ok(true, "Pay opens Stripe's page");

  const guest = orderRow(lastOrder());
  ok(
    guest.status === "PENDING" && guest.total === m8 + 699 && guest.session.startsWith("cs_"),
    "pending order recorded at the server's price",
  );
  await p.goto(`${base}/checkout/success?order=${guest.id}`);
  await v('h1:has-text("doesn\'t exist")').waitFor();
  ok(true, "a guest order can't be viewed without its Stripe session");

  const paid = await deliver("checkout.session.completed", paidSession(guest));
  ok(paid.status === 200 && orderRow(guest.id).status === "PAID", "signed webhook marks the order paid");
  ok(
    psql(`select "shipTo"->>'city' from "Order" where id = '${guest.id}'`) === "Dayton",
    "shipping address from Stripe is saved",
  );
  ok(
    (await deliver("checkout.session.completed", paidSession(guest), { id: paid.id })).body?.result === "duplicate",
    "a repeated webhook is applied once",
  );
  await p.goto(`${base}/checkout/success?order=${guest.id}&session_id=${guest.session}`);
  await v('[data-testid=order-heading]:has-text("Thanks")').waitFor();
  ok(
    (await v("[data-testid=order-number]").innerText()).includes(`Order ${guest.number} is paid`),
    "order page shows it paid",
  );
  await v('[data-testid=cart-button][aria-label="Cart, empty"]').waitFor();
  ok(true, "cart is emptied after the order");

  const checkoutApi = (data, headers = { origin: base }) => p.request.post(base + "/api/checkout", { data, headers });
  const ro = { sku: "PF-RO-SET3", quantity: 1, mode: "once" };
  ok(
    (await checkoutApi({ items: [ro], expectedTotalCents: 1 }, {})).status() === 403,
    "checkout refuses cross-site requests",
  );
  const changed = await checkoutApi({ items: [{ ...ro, unitCents: 1 }], expectedTotalCents: 1 });
  const roTotal = (await changed.json()).cart?.totalCents;
  ok(changed.status() === 409 && roTotal > 1, "checkout won't charge a total the server didn't price");
  const subTotal = (await (await checkoutApi({ items: [{ ...ro, mode: "subscribe" }], expectedTotalCents: 0 })).json())
    .cart?.totalCents;
  ok(
    (await checkoutApi({ items: [{ ...ro, mode: "subscribe" }], expectedTotalCents: subTotal })).status() === 401,
    "subscriptions need an account",
  );
  const short = orderRow((await (await checkoutApi({ items: [ro], expectedTotalCents: roTotal })).json()).orderId);
  await deliver("checkout.session.completed", paidSession(short, { amount_total: short.total - 100 }));
  ok(orderRow(short.id).needsReview === "t", "a payment that differs from the order is flagged for review");
  const lapsed = orderRow((await (await checkoutApi({ items: [ro], expectedTotalCents: roTotal })).json()).orderId);
  await deliver("checkout.session.expired", {
    ...paidSession(lapsed),
    status: "expired",
    payment_status: "unpaid",
  });
  ok(orderRow(lapsed.id).status === "CANCELLED", "an expired checkout cancels its order");

  // ─────────── Sandbox and live kept apart ───────────
  ok(psql(`select livemode from "Order" where id = '${guest.id}'`) === "f", "orders record the Stripe mode");
  const other = orderRow((await (await checkoutApi({ items: [ro], expectedTotalCents: roTotal })).json()).orderId);
  // This server isn't production (PUREFLOW_ENV), so live events are refused outright.
  const fromLive = await deliver("checkout.session.completed", paidSession(other), { livemode: true });
  ok(
    fromLive.status === 403 && orderRow(other.id).status === "PENDING",
    "a live event is refused outside production and changes nothing",
  );
  // As if the live site, sharing this database, had made the order.
  psql(`update "Order" set livemode = true where id = '${other.id}'`);
  await deliver("checkout.session.completed", paidSession(other));
  await deliver("checkout.session.expired", { ...paidSession(other), status: "expired", payment_status: "unpaid" });
  await deliver("charge.refunded", {
    id: `ch_e2e_${other.number}`,
    object: "charge",
    payment_intent: `pi_e2e_${other.number}`,
    refunded: true,
    metadata: { orderId: other.id },
  });
  ok(orderRow(other.id).status === "PENDING", "sandbox events can't pay, cancel or refund a live order");
  psql(`update "Order" set livemode = false where id = '${other.id}'`);

  // ─────────── Repeated, simultaneous and late events ───────────
  const sameId = `evt_e2e_twice_${Date.now()}`;
  const both = await Promise.all([
    deliver("checkout.session.completed", paidSession(short), { id: sameId }),
    deliver("checkout.session.completed", paidSession(short), { id: sameId }),
  ]);
  ok(
    both
      .map((r) => r.body?.result)
      .sort()
      .join() === "duplicate,processed",
    "the same event delivered twice at once is applied once",
  );
  await deliver("checkout.session.expired", { ...paidSession(guest), status: "expired", payment_status: "unpaid" });
  await deliver("checkout.session.async_payment_failed", { ...paidSession(guest), payment_status: "unpaid" });
  ok(orderRow(guest.id).status === "PAID", "a late expiry or failure doesn't undo a payment");

  const refund = (o, extra = {}) => ({
    id: `ch_e2e_${o.number}`,
    object: "charge",
    payment_intent: `pi_e2e_${o.number}`,
    amount: o.total,
    amount_refunded: o.total,
    refunded: true,
    metadata: { orderId: o.id },
    ...extra,
  });
  await deliver("charge.refunded", refund(guest, { amount_refunded: 100, refunded: false }));
  ok(orderRow(guest.id).status === "PAID", "a partial refund leaves the order paid");
  ok((await deliver("charge.refunded", refund(guest))).status === 200, "a full refund is accepted");
  ok(orderRow(guest.id).status === "REFUNDED", "a full refund marks the order refunded");
  await deliver("charge.refunded", refund(guest));
  await deliver("checkout.session.completed", paidSession(guest));
  ok(orderRow(guest.id).status === "REFUNDED", "a refunded order stays refunded when old events come again");

  // Stripe doesn't promise order: a refund can come before the payment it undoes.
  const early = await deliver("charge.refunded", refund(other));
  ok(
    early.status === 409 && orderRow(other.id).status === "PENDING",
    "a refund before its payment is sent back for Stripe to retry",
  );
  await deliver("checkout.session.completed", paidSession(other));
  ok(orderRow(other.id).status === "PAID", "the payment is recorded when it arrives");
  const retried = await deliver("charge.refunded", refund(other), { id: early.id });
  ok(
    retried.body?.result === "processed" && orderRow(other.id).status === "REFUNDED",
    "Stripe's retry of the refund then applies it",
  );

  // ─────────── Accounts and the hub ───────────
  await p.goto(base + "/account/subscriptions");
  await p.waitForURL((u) => u.pathname === "/account/login");
  ok(true, "hub requires sign-in");

  const email = `e2e${Date.now()}@example.com`;
  const password = "Filters2026x";
  await p.goto(base + "/account/register?callbackUrl=/account/subscriptions");
  await v("#f-name").fill("Test Customer");
  await v("#f-email").fill(email);
  await v("#f-password").fill(password);
  await v("button[type=submit]").click();
  await p.waitForURL(atHub);
  await v('a:has-text("Add a location")').waitFor();
  ok(true, "new account starts with an empty hub");
  await p.goto(base + "/admin/schedule");
  await p.waitForURL((u) => u.pathname === "/account/login");
  ok((await p.locator("[data-testid=schedule-stop]").count()) === 0, "a customer can't open the staff schedule");

  async function addLocation(name, line1, city, zip, kind = "HOME") {
    await p.goto(base + "/account/locations/new");
    if (kind === "BUSINESS") await v('label:has-text("Business")').click();
    await v("#loc-name").fill(name);
    await v("#loc-line1").fill(line1);
    await v("#loc-city").fill(city);
    await v("#loc-postalCode").fill(zip);
    const hint = await v("[role=status]").innerText();
    await v('button:has-text("Save location")').click();
    await p.waitForURL(atHub);
    await v(`[role=tab]:has-text("${name}")`).waitFor();
    return hint;
  }
  ok(
    (await addLocation("Home", "100 Main St", "Dayton", "45402")).startsWith("Good news"),
    "Dayton ZIP gets hand service",
  );
  ok(
    (await addLocation("Office", "1 Capitol Sq", "Columbus", "43215", "BUSINESS")).includes("Value plan"),
    "Columbus ZIP is shipping only",
  );

  await p.goto(base + "/account/locations/new");
  await v("#loc-name").fill("Bad");
  await v("#loc-line1").fill("x");
  await v("#loc-city").fill("x");
  await v("#loc-postalCode").fill("abc");
  await v('button:has-text("Save location")').click();
  await v("#loc-postalCode-err").waitFor();
  ok((await v("#loc-postalCode-err").innerText()).includes("ZIP"), "invalid ZIP rejected by the server");

  async function addFilter(location, productText, size, label, plan) {
    await p.goto(base + "/account/subscriptions/new");
    await v("#sub-location").selectOption({ label: location });
    await v("#sub-product").selectOption(
      await v("#sub-product").locator("option", { hasText: productText }).first().getAttribute("value"),
    );
    if (size)
      await v("#sub-variant").selectOption(
        await v("#sub-variant").locator("option", { hasText: size }).first().getAttribute("value"),
      );
    await v("#sub-label").fill(label);
    const inPersonDisabled = await v("input[name=plan][value=good]").isDisabled();
    if (plan !== "value") await v(`label:has(input[name=plan][value=${plan}])`).click();
    await v('button:has-text("Add filter")').click();
    await p.waitForURL(atHub);
    await v(`h3:text-is("${label}")`).waitFor();
    return inPersonDisabled;
  }
  ok(
    (await addFilter("Home", "MERV 11", "20 × 25 × 1,", "Furnace return", "best")) === false,
    "Good and Best offered at the Dayton home",
  );
  ok(
    (await addFilter("Office", "MERV 13", "24 × 24 × 2", "RTU-1", "value")) === true,
    "Good and Best not offered at the Columbus office",
  );

  await p.goto(base + "/account/subscriptions");
  await v('[role=tab]:has-text("Home")').click();
  const card = v('li:has(h3:text-is("Furnace return"))');
  ok(await card.locator("input[value=best]").isChecked(), "new filter saved on Best");

  // Capture the hub's server action request so it can be replayed with tampered input.
  let captured;
  p.on("request", (r) => {
    // Only the hub's per-filter action: its body is a JSON action with a "type".
    if (r.method() === "POST" && r.headers()["next-action"] && (r.postData() ?? "").includes('"type"'))
      captured = { url: r.url(), headers: r.headers() };
  });
  await card.locator("label:has(input[value=good])").click();
  await card.locator('[role=status]:has-text("Switched to Good")').waitFor();
  await card.locator('button:has-text("Skip next")').click();
  await card.locator('[role=status]:has-text("Skipped")').waitFor();
  await p.reload();
  await v('[role=tab]:has-text("Home")').click();
  ok(
    await v('li:has(h3:text-is("Furnace return"))').locator("input[value=good]").isChecked(),
    "plan change persists after reload",
  );

  await v('[role=tab]:has-text("Office")').click();
  ok(
    await v('li:has(h3:text-is("RTU-1"))').locator("input[value=best]").isDisabled(),
    "Best disabled on the office card",
  );

  // ── Server-side checks: replay the action with tampered input ──
  const subId = (owner, label) =>
    psql(
      `select s.id from "Subscription" s join "Location" l on l.id = s."locationId" join "User" u on u.id = l."userId" where u.email = '${owner}' and s.label = '${label}' limit 1`,
    );
  const send = (payload) =>
    p.evaluate(
      async ({ url, headers, body }) => {
        const h = { ...headers };
        delete h["content-length"];
        return (await fetch(url, { method: "POST", headers: h, body })).text();
      },
      { ...captured, body: JSON.stringify([payload]) },
    );
  const demoSub = subId(demoEmail, "Furnace return");
  const officeSub = subId(email, "RTU-1");
  const snapshot = (id) => psql(`select "nextShipOn", plan, quantity from "Subscription" where id = '${id}'`);
  const demoBefore = snapshot(demoSub);
  ok(
    (await send({ type: "skip", id: demoSub })).includes("couldn't find that filter"),
    "another customer's filter is refused",
  );
  ok(
    (await send({ type: "setPlan", id: demoSub, plan: "value" })).includes("couldn't find that filter"),
    "another customer's plan is refused",
  );
  ok(snapshot(demoSub) === demoBefore, "another customer's filter unchanged in the database");
  ok(
    (await send({ type: "setPlan", id: officeSub, plan: "good" })).includes("isn't offered at this address"),
    "forged Good outside the service area is refused",
  );
  ok(
    (await send({ type: "setPlan", id: officeSub, plan: "platinum" })).includes("isn't valid"),
    "unknown plan refused",
  );
  ok(
    (await send({ type: "setQuantity", id: officeSub, quantity: 10000 })).includes("isn't valid"),
    "out-of-range quantity refused",
  );
  ok(snapshot(officeSub).endsWith("|VALUE|1"), "office filter unchanged in the database");

  // ── Card on file, subscription checkout and renewals ──
  const locId = (name) =>
    psql(
      `select l.id from "Location" l join "User" u on u.id = l."userId" where u.email = '${email}' and l.name = '${name}'`,
    );
  await p.goto(base + "/account/subscriptions");
  await v('[data-testid=hub-card]:has-text("No card on file")').waitFor();
  ok(true, "hub asks for a card");
  await p.goto(base + "/account");
  ok((await v("[data-testid=card-on-file]").innerText()) === "No card on file", "account shows no card yet");
  await v('button:has-text("Add a card")').click();
  await p.waitForURL(atStripe);
  const userId = psql(`select id from "User" where email = '${email}'`);
  const customer = psql(`select "stripeCustomerId" from "User" where id = '${userId}'`);
  ok(customer.startsWith("cus_"), "Add a card opens Stripe with a customer for the account");
  const setup = {
    object: "checkout.session",
    mode: "setup",
    status: "complete",
    payment_status: "no_payment_required",
  };
  const demoId = psql(`select id from "User" where email = '${demoEmail}'`);
  await deliver("checkout.session.completed", {
    ...setup,
    id: "cs_test_e2e_forged",
    customer,
    setup_intent: "seti_e2e",
    metadata: { userId: demoId },
  });
  ok(
    psql(`select coalesce("paymentMethodId", '') from "User" where id = '${demoId}'`) === "",
    "a card can't be put on another account",
  );
  await deliver("checkout.session.completed", {
    ...setup,
    id: "cs_test_e2e_setup",
    customer,
    setup_intent: "seti_e2e",
    metadata: { userId },
  });
  await p.goto(base + "/account");
  ok(
    (await v("[data-testid=card-on-file]").innerText()).startsWith("Visa ending in 4242"),
    "card saved from Stripe's page, last 4 digits only",
  );

  const fridge = Number(psql('SELECT "priceCents" FROM "Variant" WHERE sku = \'PF-RF-EDR1RXD1\''));
  await p.goto(base + "/products/fridge-filter-edr1rxd1");
  await v('button:has-text("Add to cart")').click();
  await v("[data-testid=cart-line]").waitFor();
  await v('dialog a:has-text("Checkout")').click();
  await v("[data-testid=subscription-terms]").waitFor();
  ok(
    (await p.locator('label:has-text("Another address")').filter({ visible: true }).count()) === 0 &&
      (await v("label:has(input:checked)").innerText()).includes("Home"),
    "subscriptions ship to a saved address",
  );
  const subPrice = Math.round(fridge * 0.85);
  ok((await v("[data-testid=checkout-total]").innerText()) === money(subPrice), "subscription ships free at 15% off");
  await v('button:has-text("Pay")').click();
  await p.waitForURL(atStripe);
  const subOrder = { ...orderRow(lastOrder()), customer };
  ok(subOrder.locationId === locId("Home") && subOrder.total === subPrice, "order ships to the chosen address");
  // The webhook and its repeats racing each other, plus the async-payment event for the same session.
  const subEvent = `evt_e2e_sub_${Date.now()}`;
  const subPaid = paidSession(subOrder, { collected_information: null });
  await Promise.all([
    deliver("checkout.session.completed", subPaid, { id: subEvent }),
    deliver("checkout.session.async_payment_succeeded", subPaid),
    deliver("checkout.session.completed", subPaid, { id: subEvent }),
    deliver("checkout.session.completed", subPaid),
  ]);
  const fridgeVariant = psql(`select id from "Variant" where sku = 'PF-RF-EDR1RXD1'`);
  ok(
    psql(
      `select count(*) from "Subscription" where "locationId" = '${locId("Home")}' and "variantId" = '${fridgeVariant}'`,
    ) === "1",
    "four deliveries at once start the subscription once",
  );
  ok(
    psql(
      `select s.livemode from "Subscription" s join "OrderLine" ol on ol."subscriptionId" = s.id where ol."orderId" = '${subOrder.id}'`,
    ) === "f",
    "the subscription records the order's Stripe mode",
  );
  const [fridgeSub, fridgeLabel, fridgePlan, fridgeNext] = psql(
    `select s.id, s.label, s.plan, s."nextShipOn" from "Subscription" s join "OrderLine" ol on ol."subscriptionId" = s.id where ol."orderId" = '${subOrder.id}'`,
  ).split("|");
  ok(
    fridgeLabel === "Refrigerator" && fridgePlan === "VALUE" && fridgeNext === addDays(today, 180),
    "paying starts the subscription; the next one ships in 6 months",
  );
  await p.goto(`${base}/checkout/success?order=${subOrder.id}&session_id=${subOrder.session}`);
  await v(':text("Your subscription is set up")').waitFor();
  ok(true, "order page links the new subscription");

  // ── Payments that don't match are kept but held: nothing starts until a person checks ──
  const homeId = locId("Home");
  const fridgeSubs = () =>
    psql(`select count(*) from "Subscription" where "locationId" = '${homeId}' and "variantId" = '${fridgeVariant}'`);
  const review = (id) => psql(`select "needsReview", coalesce("reviewReason", '') from "Order" where id = '${id}'`);
  const subCheckout = async () => {
    psql(`DELETE FROM "RateLimit"`);
    const res = await checkoutApi({
      items: [{ sku: "PF-RF-EDR1RXD1", quantity: 1, mode: "subscribe" }],
      expectedTotalCents: subPrice,
      locationId: homeId,
    });
    return { ...orderRow((await res.json()).orderId), customer };
  };
  psql(`update "User" set "cardLast4" = '0000' where id = '${userId}'`);
  const subsBefore = fridgeSubs();
  const holds = [
    [
      "paid_after_cancel",
      {},
      (o) => deliver("checkout.session.expired", { ...paidSession(o), status: "expired", payment_status: "unpaid" }),
    ],
    ["amount_mismatch", { amount_total: subPrice - 1 }],
    ["currency_mismatch", { currency: "eur" }],
    ["customer_mismatch", { customer: "cus_e2e_someone_else" }],
    ["held_for_review", {}, async (o) => psql(`update "Order" set "needsReview" = true where id = '${o.id}'`)],
  ];
  let heldOrder;
  for (const [reason, change, before] of holds) {
    const o = await subCheckout();
    await before?.(o);
    const event = paidSession(o, { collected_information: null, ...change });
    await deliver("checkout.session.completed", event);
    // Stripe sends it again, and the async event for the same session arrives too.
    await deliver("checkout.session.completed", event);
    await deliver("checkout.session.async_payment_succeeded", event);
    ok(
      orderRow(o.id).status === "PAID" && review(o.id) === `t|${reason}` && fridgeSubs() === subsBefore,
      `${reason.replaceAll("_", " ")}: payment kept, held for review, no subscription started`,
    );
    heldOrder ??= o;
  }
  ok(
    psql(`select "cardLast4" from "User" where id = '${userId}'`) === "0000",
    "a held payment doesn't change the card on file",
  );
  psql(`update "User" set "cardLast4" = '4242' where id = '${userId}'`);
  await p.goto(`${base}/checkout/success?order=${heldOrder.id}&session_id=${heldOrder.session}`);
  await v("[data-testid=order-held]").waitFor();
  ok(
    (await v("[data-testid=order-heading]").innerText()).includes("checking your order") &&
      (await p.locator(':text("Your subscription is set up")').filter({ visible: true }).count()) === 0,
    "the success page says the order is being checked, not that a subscription started",
  );
  await p.goto(base + "/account/orders");
  const heldRow = v(`[data-testid=orders] > li:has(summary :text-is("Order ${heldOrder.number}"))`);
  ok(
    (await heldRow.locator("summary").innerText()).includes("Paid, being checked"),
    "the orders page shows it paid and being checked",
  );

  // A payment and a cancellation at the same moment: either it was paid first and
  // starts normally, or it was cancelled first and is held. Never both, never neither.
  for (let i = 0; i < 3; i++) {
    const o = await subCheckout();
    const before = Number(fridgeSubs());
    await Promise.all([
      deliver("checkout.session.completed", paidSession(o, { collected_information: null })),
      deliver("checkout.session.expired", { ...paidSession(o), status: "expired", payment_status: "unpaid" }),
    ]);
    const [flag, why] = review(o.id).split("|");
    const started = Number(fridgeSubs()) - before;
    ok(
      orderRow(o.id).status === "PAID" &&
        ((flag === "f" && started === 1) || (flag === "t" && why === "paid_after_cancel" && started === 0)),
      `payment racing a cancellation ends consistent (${flag === "t" ? "held" : "started"})`,
    );
  }

  // Time passes: the filter is due. stripe-mock answers every charge with
  // "requires_payment_method", so the first try reads as a decline.
  psql(`update "Subscription" set "nextShipOn" = '${today}' where id = '${fridgeSub}'`);
  ok(
    (await runBilling()).status === 401 && (await runBilling("not-the-secret")).status === 401,
    "billing run needs the cron secret",
  );
  ok((await runBilling(cronSecret)).status === 200, "billing run completes");
  const renewal = orderRow(psql(`select id from "Order" where "billingKey" = 'renewal:${locId("Home")}:${today}'`));
  ok(
    renewal.kind === "RENEWAL" && renewal.total === subPrice && renewal.status === "PAYMENT_FAILED" && renewal.pi,
    "renewal charged to the card on file at the plan price",
  );
  await runBilling(cronSecret);
  ok(
    psql(`select attempts from "Order" where id = '${renewal.id}'`) === "1",
    "a declined card isn't retried the same day",
  );
  await p.goto(base + "/account/subscriptions");
  await v('[data-testid=billing-failed]:has-text("didn\'t go through")').waitFor();
  ok(true, "hub shows the failed payment");

  // A day later the run tries again: the first payment is checked and cancelled first.
  psql(`update "Order" set "updatedAt" = now() - interval '1 day' where id = '${renewal.id}'`);
  ok((await runBilling(cronSecret)).status === 200, "billing run retries the next day");
  const retry = orderRow(renewal.id);
  ok(
    psql(`select attempts from "Order" where id = '${renewal.id}'`) === "2" &&
      retry.status === "PAYMENT_FAILED" &&
      retry.pi &&
      retry.pi !== renewal.pi,
    "the retry is a new payment, after the first one is cancelled",
  );
  await deliver("payment_intent.payment_failed", {
    id: renewal.pi,
    object: "payment_intent",
    status: "requires_payment_method",
    amount: renewal.total,
    currency: "usd",
    metadata: { orderId: renewal.id },
    last_payment_error: { type: "card_error", code: "card_declined", message: "Your card was declined." },
  });
  ok(orderRow(renewal.id).pi === retry.pi, "a late event about the first payment doesn't touch the retry");

  const renewalPaid = {
    id: retry.pi,
    object: "payment_intent",
    status: "succeeded",
    amount: renewal.total,
    amount_received: renewal.total,
    currency: "usd",
    customer,
    metadata: { orderId: renewal.id, attempt: "2" },
  };
  await Promise.all([
    deliver("payment_intent.succeeded", renewalPaid),
    deliver("payment_intent.succeeded", renewalPaid),
  ]);
  ok(
    orderRow(renewal.id).status === "PAID" &&
      psql(`select "nextShipOn" from "Subscription" where id = '${fridgeSub}'`) === addDays(today, 180),
    "a successful charge moves the subscription to its next shipment, once",
  );
  await deliver("payment_intent.payment_failed", { ...renewalPaid, status: "requires_payment_method" });
  ok(orderRow(renewal.id).status === "PAID", "a failure event after the success changes nothing");
  await runBilling(cronSecret);
  ok(
    psql(`select attempts from "Order" where id = '${renewal.id}'`) === "2",
    "a paid shipment isn't charged again by the next run",
  );

  // A renewal payment that doesn't match the charge is kept and held; the subscription doesn't move on.
  const renewalHolds = [
    ["amount_mismatch", (pi) => ({ ...pi, amount: pi.amount - 1, amount_received: pi.amount - 1 })],
    ["currency_mismatch", (pi) => ({ ...pi, currency: "eur" })],
    ["customer_mismatch", (pi) => ({ ...pi, customer: "cus_e2e_someone_else" })],
    ["payment_mismatch", (pi) => ({ ...pi, id: `pi_e2e_other_${Date.now()}` })],
    ["held_for_review", (pi) => pi, (o) => psql(`update "Order" set "needsReview" = true where id = '${o.id}'`)],
  ];
  let daysBack = 2;
  let heldRenewal;
  for (const [reason, change, before] of renewalHolds) {
    const due = addDays(today, -daysBack++);
    psql(`update "Subscription" set "nextShipOn" = '${due}' where id = '${fridgeSub}'`);
    await runBilling(cronSecret);
    const o = orderRow(psql(`select id from "Order" where "billingKey" = 'renewal:${homeId}:${due}'`));
    before?.(o);
    const pi = {
      id: o.pi,
      object: "payment_intent",
      status: "succeeded",
      amount: o.total,
      amount_received: o.total,
      currency: "usd",
      customer,
      metadata: { orderId: o.id, attempt: "1" },
    };
    await deliver("payment_intent.succeeded", change(pi));
    await deliver("payment_intent.succeeded", change(pi));
    ok(
      orderRow(o.id).status === "PAID" &&
        review(o.id) === `t|${reason}` &&
        psql(`select "nextShipOn" from "Subscription" where id = '${fridgeSub}'`) === due,
      `renewal ${reason.replaceAll("_", " ")}: payment kept, held, the subscription doesn't move on`,
    );
    heldRenewal = o;
  }
  await runBilling(cronSecret);
  ok(
    psql(`select attempts from "Order" where id = '${heldRenewal.id}'`) === "1" &&
      psql(
        `select count(*) from "Order" where "billingKey" = 'renewal:${homeId}:${addDays(today, -(daysBack - 1))}'`,
      ) === "1",
    "a held renewal isn't charged again",
  );
  psql(`update "Subscription" set "nextShipOn" = '${addDays(today, 180)}' where id = '${fridgeSub}'`);

  // Records from Stripe's other mode aren't billed, and its cards aren't charged.
  psql(`update "Subscription" set livemode = true, "nextShipOn" = '${addDays(today, -1)}' where id = '${fridgeSub}'`);
  await runBilling(cronSecret);
  ok(
    psql(`select count(*) from "Order" where "billingKey" = 'renewal:${locId("Home")}:${addDays(today, -1)}'`) === "0",
    "a live subscription isn't billed by the sandbox",
  );
  psql(`update "Subscription" set livemode = false, "nextShipOn" = '${addDays(today, 180)}' where id = '${fridgeSub}'`);
  psql(`update "User" set "stripeLivemode" = true where id = '${userId}'`);
  await p.goto(base + "/account");
  ok(
    (await v("[data-testid=card-on-file]").innerText()) === "No card on file",
    "a card from the other mode isn't offered as the card on file",
  );
  psql(`update "User" set "stripeLivemode" = false where id = '${userId}'`);
  await p.goto(base + "/account/subscriptions");
  await p.reload();
  ok(
    (await p.locator("[data-testid=billing-failed]").filter({ visible: true }).count()) === 0,
    "hub clears the notice",
  );
  await p.goto(base + "/account/orders");
  await v(`[data-testid=orders] :text("Subscription shipment ${renewal.number}")`).waitFor();
  ok(true, "orders page lists shipments");

  // ── Industrial service ──
  await addLocation("Diner", "5 Main St", "Dayton", "45403", "BUSINESS");
  ok(
    (await addFilter("Diner", "Ice machine", "i2000", "Ice machine", "best")) === false,
    "food service filter added at the Dayton diner",
  );
  let capturedService;
  p.on("request", (r) => {
    if (r.method() === "POST" && r.headers()["next-action"] && (r.postData() ?? "").includes("locationId"))
      capturedService = { url: r.url(), headers: r.headers() };
  });
  await v('button:has-text("Start industrial service")').click();
  await v('[role=status]:has-text("Industrial service started")').waitFor();
  const iceCard = v('li:has(h3:text-is("Ice machine"))');
  ok((await iceCard.innerText()).includes("Covered by Industrial service"), "filters covered by Industrial service");
  ok(
    (await v("#billing-title").locator("..").innerText()).includes("Diner, site service"),
    "billing shows the monthly site service",
  );
  await p.reload();
  await v('[role=tab]:has-text("Diner")').click();
  await v('button:has-text("End industrial service")').waitFor();
  ok(true, "Industrial service persists after reload");
  const service = orderRow(
    psql(`select id from "Order" where kind = 'SERVICE' and "locationId" = '${locId("Diner")}'`),
  );
  ok(service.total === 14900 && service.pi, "first month of Industrial service charged when it starts");
  await deliver("payment_intent.succeeded", {
    id: service.pi,
    object: "payment_intent",
    status: "succeeded",
    amount: service.total,
    currency: "usd",
    customer,
    metadata: { orderId: service.id, attempt: "1" },
  });
  ok(
    psql(`select "servicePaidMonths" from "Location" where id = '${locId("Diner")}'`) === "1",
    "a paid month counts toward the contract",
  );

  const sendService = (payload) =>
    p.evaluate(
      async ({ url, headers, body }) => {
        const h = { ...headers };
        delete h["content-length"];
        return (await fetch(url, { method: "POST", headers: h, body })).text();
      },
      { ...capturedService, body: JSON.stringify([payload]) },
    );
  ok(
    (await sendService({ locationId: locId("Home"), on: true })).includes("for business locations"),
    "forged Industrial service on a home is refused",
  );
  ok(
    (await sendService({ locationId: locId("Office"), on: true })).includes("for business locations"),
    "forged Industrial service outside the area is refused",
  );
  const demoLoc = psql(
    `select l.id from "Location" l join "User" u on u.id = l."userId" where u.email = '${demoEmail}' and l.name = 'Riverside Diner'`,
  );
  ok(
    (await sendService({ locationId: demoLoc, on: false })).includes("couldn't find that location"),
    "another customer's site is refused",
  );
  ok(
    psql(`select "industrialService" from "Location" where id = '${demoLoc}'`) === "t",
    "another customer's site unchanged",
  );
  const iceId = subId(email, "Ice machine");
  ok(
    (await send({ type: "setPlan", id: iceId, plan: "value" })).includes("covered by Industrial service"),
    "forged plan change at an industrial site is refused",
  );
  ok(
    psql(`select plan from "Subscription" where id = '${iceId}'`) === "INDUSTRIAL",
    "industrial filter unchanged in the database",
  );

  // ─────────── Cancelling a filter ───────────
  psql(`DELETE FROM "RateLimit"`);
  const furnaceSub = subId(email, "Furnace return");
  const subRow = (id) => psql(`select status, coalesce("nextShipOn"::text, '') from "Subscription" where id = '${id}'`);
  const orderLines = (id) =>
    psql(`select coalesce("subscriptionId", '') from "OrderLine" where "orderId" = '${id}' order by "subscriptionId"`);
  const lineTotal = (orderId, subscription) =>
    Number(
      psql(
        `select "totalCents" from "OrderLine" where "orderId" = '${orderId}' and "subscriptionId" = '${subscription}'`,
      ),
    );
  // Shipments of the refrigerator filter in each state a cancellation meets. stripe-mock
  // declines every first try, so each run leaves a failed charge.
  const renewalAt = async (due, subs) => {
    psql(`update "Subscription" set "nextShipOn" = '${due}' where id in (${subs.map((s) => `'${s}'`).join(",")})`);
    await runBilling(cronSecret);
    return orderRow(psql(`select id from "Order" where "billingKey" = 'renewal:${homeId}:${due}'`));
  };
  const [d1, d2, d3, d4] = [-40, -41, -42, -43].map((n) => addDays(today, n));
  const furnaceNext = psql(`select "nextShipOn" from "Subscription" where id = '${furnaceSub}'`);
  // Two charges in flight: started before the cancellation, waiting on Stripe.
  const inFlightPaid = await renewalAt(d4, [fridgeSub]);
  const inFlightDeclined = await renewalAt(d3, [fridgeSub]);
  psql(`update "Order" set status = 'PENDING' where id in ('${inFlightPaid.id}', '${inFlightDeclined.id}')`);
  // Declined and waiting to retry: one with only this filter, one with another filter too.
  const alone = await renewalAt(d2, [fridgeSub]);
  // Both stay due on d1 until a charge for that shipment succeeds.
  const mixed = await renewalAt(d1, [fridgeSub, furnaceSub]);
  ok(
    [inFlightPaid, inFlightDeclined, alone, mixed].every((o) => o.kind === "RENEWAL" && o.pi) &&
      alone.status === "PAYMENT_FAILED" &&
      mixed.status === "PAYMENT_FAILED" &&
      orderLines(mixed.id).split("\n").length === 2,
    "set up: two charges in flight, two declined shipments waiting to retry",
  );
  const furnaceLine = lineTotal(mixed.id, furnaceSub);
  const paidBefore = psql(
    `select string_agg(o.id || ':' || o.status || ':' || o."totalCents" || ':' || o."needsReview", ',' order by o.id) from "Order" o where o.status = 'PAID' and exists (select 1 from "OrderLine" l where l."orderId" = o.id and l."subscriptionId" = '${fridgeSub}')`,
  );
  const others = () =>
    [furnaceSub, officeSub, subId(email, "Ice machine"), demoSub]
      .map((id) => subRow(id) + "|" + snapshot(id))
      .join(",");
  const othersBefore = others();
  const dinerContract = () =>
    psql(
      `select "industrialService", "serviceStartedOn", "servicePaidMonths" from "Location" where id = '${locId("Diner")}'`,
    );
  const dinerBefore = dinerContract();
  const lastOrderBeforeCancel = Number(psql(`select max(number) from "Order"`));

  // A second tab, opened before the cancellation and never reloaded.
  const staleContext = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await staleContext.addCookies(await p.context().cookies());
  const stale = await staleContext.newPage();
  await stale.goto(base + "/account/subscriptions");
  await stale.locator('[role=tab]:has-text("Home")').filter({ visible: true }).first().click();
  const staleCard = stale.locator('li:has(h3:text-is("Refrigerator"))').filter({ visible: true }).first();
  await staleCard.waitFor();

  let capturedCancel;
  p.on("request", (r) => {
    const body = r.postData() ?? "";
    if (r.method() === "POST" && r.headers()["next-action"] && body.includes('"label"') && !body.includes('"type"'))
      capturedCancel = { url: r.url(), headers: r.headers() };
  });
  await p.goto(base + "/account/subscriptions");
  await v('[role=tab]:has-text("Home")').click();
  await v('[data-testid=billing-failed]:has-text("Some payments didn\'t go through")').waitFor();
  const fridgeCard = v('li:has(h3:text-is("Refrigerator"))');
  const focused = () => p.evaluate(() => document.activeElement?.textContent?.trim() ?? "");
  await fridgeCard.locator('button:has-text("Cancel filter")').click();
  const confirm = fridgeCard.locator("[data-testid=cancel-confirm]");
  await confirm.waitFor();
  const question = await confirm.innerText();
  ok(
    question.includes("Cancel Refrigerator?") &&
      question.includes("PF-RF-EDR1RXD1") &&
      !question.includes("Industrial service") &&
      (await focused()) === "Keep filter",
    "cancelling asks first, naming the filter and its part, with focus on Keep filter",
  );
  await p.keyboard.press("Escape");
  await confirm.waitFor({ state: "detached" });
  ok((await focused()) === "Cancel filter", "Escape closes the question and returns focus");
  await fridgeCard.locator('button:has-text("Cancel filter")').click();
  await fridgeCard.locator('button:has-text("Keep filter")').click();
  await confirm.waitFor({ state: "detached" });
  ok(subRow(fridgeSub).startsWith("ACTIVE|"), "Keep filter changes nothing");

  await fridgeCard.locator('button:has-text("Cancel filter")').click();
  await fridgeCard.locator('button:has-text("Cancel this filter")').click();
  await v('[data-testid=cancel-notice]:has-text("Refrigerator cancelled")').waitFor();
  ok(
    (await p.locator('li:has(h3:text-is("Refrigerator"))').filter({ visible: true }).count()) === 0 &&
      (await focused()).startsWith("Refrigerator cancelled"),
    "the filter leaves the page and focus moves to the notice",
  );
  ok(subRow(fridgeSub) === "CANCELLED|", "cancelled for good, with no next shipment");
  const failedNotice = await v("[data-testid=billing-failed]").innerText();
  ok(
    failedNotice.includes("A payment didn't go through") &&
      failedNotice.includes(`Order ${mixed.number}`) &&
      !failedNotice.includes(`Order ${alone.number}`),
    "the payment notice updates without the dropped shipment",
  );
  ok(
    orderRow(alone.id).status === "CANCELLED",
    "a declined shipment of only this filter is cancelled, so it's never retried",
  );
  const repriced = orderRow(mixed.id);
  ok(
    repriced.status === "PAYMENT_FAILED" && repriced.total === furnaceLine && orderLines(mixed.id) === furnaceSub,
    "a declined shipment with another filter drops this one and is repriced",
  );
  ok(
    [inFlightPaid, inFlightDeclined].every((o) => {
      const now = orderRow(o.id);
      return now.status === "PENDING" && now.total === o.total && orderLines(o.id) === fridgeSub;
    }),
    "charges already in flight are left alone",
  );
  ok(
    psql(
      `select string_agg(o.id || ':' || o.status || ':' || o."totalCents" || ':' || o."needsReview", ',' order by o.id) from "Order" o where o.status = 'PAID' and exists (select 1 from "OrderLine" l where l."orderId" = o.id and l."subscriptionId" = '${fridgeSub}')`,
    ) === paidBefore,
    "paid orders with this filter are unchanged",
  );
  ok(others() === othersBefore, "other filters, and other customers' filters, are unchanged");
  await p.reload();
  await v('[role=tab]:has-text("Home")').click();
  await v('li:has(h3:text-is("Furnace return"))').waitFor();
  ok(
    (await p.locator('li:has(h3:text-is("Refrigerator"))').filter({ visible: true }).count()) === 0,
    "still gone after reload",
  );

  // The stale tab still shows the filter. Nothing it sends brings it back.
  await staleCard.locator('button:has-text("Skip next")').click();
  await staleCard.locator('[role=status]:has-text("This filter was cancelled")').waitFor();
  ok(subRow(fridgeSub) === "CANCELLED|", "a skip from a tab opened before cancelling is refused");
  for (const action of [
    { type: "resume", id: fridgeSub },
    { type: "pause", id: fridgeSub },
    { type: "shipNow", id: fridgeSub },
    { type: "setInterval", id: fridgeSub, intervalDays: 90 },
    { type: "setPlan", id: fridgeSub, plan: "good" },
  ]) {
    ok((await send(action)).includes("This filter was cancelled"), `a replayed ${action.type} is refused`);
  }
  ok(subRow(fridgeSub) === "CANCELLED|", "still cancelled, with no next shipment");
  await staleContext.close();

  // ── Server-side checks on the cancel action ──
  const sendCancel = (payload) =>
    p.evaluate(
      async ({ url, headers, body }) => {
        const h = { ...headers };
        delete h["content-length"];
        return (await fetch(url, { method: "POST", headers: h, body })).text();
      },
      { ...capturedCancel, body: JSON.stringify([payload]) },
    );
  ok(
    (await sendCancel({ id: fridgeSub, label: "Refrigerator" })).includes("This filter was cancelled"),
    "cancelling twice is refused",
  );
  ok(
    (await sendCancel({ id: demoSub, label: "Furnace return" })).includes("couldn't find that filter") &&
      subRow(demoSub).startsWith("ACTIVE|"),
    "another customer's filter can't be cancelled",
  );
  ok(
    (await sendCancel({ id: furnaceSub, label: "Refrigerator" })).includes("changed since the page loaded") &&
      subRow(furnaceSub).startsWith("ACTIVE|"),
    "the label has to match the filter being cancelled",
  );
  ok(
    (await sendCancel({ id: furnaceSub })).includes("isn't valid") && subRow(furnaceSub).startsWith("ACTIVE|"),
    "a cancel without the confirmed filter is refused",
  );
  // Two tabs cancelling the same filter at once: one cancels it, the other is told.
  const racing = await Promise.all([1, 2, 3].map(() => sendCancel({ id: officeSub, label: "RTU-1" })));
  ok(
    racing.filter((r) => r.includes('"ok":true')).length === 1 &&
      racing.filter((r) => r.includes("This filter was cancelled")).length === 2 &&
      subRow(officeSub) === "CANCELLED|",
    "three cancels at once cancel it once",
  );

  // ── Billing after cancelling ──
  const sinceCancel = () =>
    psql(
      `select count(*) from "OrderLine" l join "Order" o on o.id = l."orderId" where l."subscriptionId" in ('${fridgeSub}', '${officeSub}') and o.number > ${lastOrderBeforeCancel}`,
    );
  psql(`update "Order" set "updatedAt" = now() - interval '1 day' where id in ('${mixed.id}', '${alone.id}')`);
  ok((await runBilling(cronSecret)).status === 200, "billing run completes");
  const retriedMixed = orderRow(mixed.id);
  ok(
    psql(`select attempts from "Order" where id = '${mixed.id}'`) === "2" &&
      retriedMixed.total === furnaceLine &&
      orderLines(mixed.id) === furnaceSub,
    "the retry charges only the filter still active",
  );
  ok(
    psql(`select attempts from "Order" where id = '${alone.id}'`) === "1" &&
      orderRow(alone.id).status === "CANCELLED" &&
      sinceCancel() === "0",
    "cancelled filters aren't billed again",
  );
  psql(`update "Subscription" set "nextShipOn" = '${furnaceNext}' where id = '${furnaceSub}'`);

  // The charges in flight settle: one paid, one declined.
  await deliver("payment_intent.succeeded", {
    id: inFlightPaid.pi,
    object: "payment_intent",
    status: "succeeded",
    amount: inFlightPaid.total,
    amount_received: inFlightPaid.total,
    currency: "usd",
    customer,
    metadata: { orderId: inFlightPaid.id, attempt: "1" },
  });
  ok(
    orderRow(inFlightPaid.id).status === "PAID" &&
      review(inFlightPaid.id) === "f|" &&
      subRow(fridgeSub) === "CANCELLED|",
    "a charge in flight that succeeds is kept, and the filter stays cancelled with no next shipment",
  );
  await deliver("payment_intent.payment_failed", {
    id: inFlightDeclined.pi,
    object: "payment_intent",
    status: "requires_payment_method",
    amount: inFlightDeclined.total,
    currency: "usd",
    customer,
    metadata: { orderId: inFlightDeclined.id, attempt: "1" },
    last_payment_error: { type: "card_error", code: "card_declined", message: "Your card was declined." },
  });
  ok(
    orderRow(inFlightDeclined.id).status === "CANCELLED",
    "a charge in flight that's declined isn't retried for a cancelled filter",
  );

  // ── Industrial site: cancelling one filter leaves the contract ──
  await p.goto(base + "/account/subscriptions");
  await v('[role=tab]:has-text("Diner")').click();
  const ice = v('li:has(h3:text-is("Ice machine"))');
  await ice.locator('button:has-text("Cancel filter")').click();
  ok(
    (await ice.locator("[data-testid=cancel-confirm]").innerText()).includes(
      "Industrial service at this site continues",
    ),
    "at an industrial site the question says the service continues",
  );
  await ice.locator('button:has-text("Cancel this filter")').click();
  await v('[data-testid=cancel-notice]:has-text("Ice machine cancelled")').waitFor();
  ok(
    subRow(subId(email, "Ice machine")) === "CANCELLED|" &&
      dinerContract() === dinerBefore &&
      psql(`select status from "Order" where id = '${service.id}'`) === "PAID",
    "the site's Industrial service contract and its paid month are unchanged",
  );
  await p.reload();
  await v('[role=tab]:has-text("Diner")').click();
  await v('button:has-text("End industrial service")').waitFor();
  ok(true, "Industrial service still on after reload");

  // ── The sample hub works the same, without saving ──
  let sampleActions = 0;
  const countActions = (r) => r.method() === "POST" && r.headers()["next-action"] && sampleActions++;
  p.on("request", countActions);
  await p.goto(base + "/subscriptions/sample");
  const sampleCard = v('li:has(h3:text-is("Kitchen refrigerator"))');
  await sampleCard.locator('button:has-text("Cancel filter")').click();
  await sampleCard.locator('button:has-text("Cancel this filter")').click();
  await v('[data-testid=cancel-notice]:has-text("Kitchen refrigerator cancelled")').waitFor();
  ok(
    (await p.locator('li:has(h3:text-is("Kitchen refrigerator"))').filter({ visible: true }).count()) === 0 &&
      sampleActions === 0,
    "the sample hub cancels on the page only",
  );
  await p.reload();
  await v('li:has(h3:text-is("Kitchen refrigerator"))').waitFor();
  ok(true, "the sample is back after reload");
  p.off("request", countActions);

  // ── Sign out, wrong password, demo account ──
  await p.goto(base + "/account");
  await v('button:has-text("Sign out")').click();
  await p.waitForURL((u) => u.pathname === "/");
  await p.goto(base + "/account/login?callbackUrl=/account/subscriptions");
  await v("#f-email").fill(demoEmail);
  await v("#f-password").fill("wrong-password-1");
  await v("button[type=submit]").click();
  await v("form [role=alert]").waitFor();
  ok((await v("form [role=alert]").innerText()).includes("don't match"), "wrong password rejected");
  await v("#f-password").fill(demoPassword);
  await v("button[type=submit]").click();
  await p.waitForURL(atHub);
  await v("[role=tab]").waitFor();
  ok((await p.locator("[role=tab]").filter({ visible: true }).count()) === 3, "demo customer sees 3 locations");

  ok(errors.length === 0, "no console errors " + JSON.stringify(errors));
  await b.close();

  // ── Rate limits are counted in the database, shared by every instance ──
  psql(`DELETE FROM "RateLimit"`);
  const pricing = () =>
    fetch(base + "/api/cart/price", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ lines: [] }),
    });
  let refused = 0;
  for (let i = 0; i < 61; i++) if ((await pricing()).status === 429) refused++;
  const over = await pricing();
  ok(
    refused === 1 && over.status === 429 && Number(over.headers.get("retry-after")) > 0,
    "cart pricing refused after 60 a minute",
  );
  ok(psql(`SELECT max("count") FROM "RateLimit"`) === "62", "rate limit counts are kept in the database");
  psql(`DELETE FROM "RateLimit"`);
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
