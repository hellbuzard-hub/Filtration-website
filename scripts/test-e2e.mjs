// End-to-end check of the storefront and cart, checkout and payments,
// accounts, locations, the service area and the hub.
// Needs a running server (npm start), a migrated and seeded database with the
// demo customer, and Playwright available to Node.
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
const dbUrl = (process.env.DATABASE_URL || "").replace(/\?.*$/, "");
if (!demoEmail || !demoPassword || !dbUrl) throw new Error("Set DATABASE_URL, SEED_DEMO_EMAIL and SEED_DEMO_PASSWORD");
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
const cronSecret = process.env.CRON_SECRET;
if (!webhookSecret || !cronSecret)
  throw new Error("Set STRIPE_WEBHOOK_SECRET and CRON_SECRET (payments use stripe-mock)");
const psql = (sql) => execFileSync("psql", [dbUrl, "-At", "-c", sql]).toString().trim();
const today = new Date().toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Stripe's webhook signature: HMAC-SHA256 of "timestamp.payload" with the endpoint secret.
let eventSeq = 0;
async function deliver(type, object, { id, secret = webhookSecret } = {}) {
  id ??= `evt_e2e_${Date.now()}_${++eventSeq}`;
  const payload = JSON.stringify({
    id,
    object: "event",
    type,
    api_version: "2026-11-18.endive",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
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
  await deliver("checkout.session.completed", paidSession(subOrder, { collected_information: null }));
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
  await deliver("payment_intent.succeeded", {
    id: renewal.pi,
    object: "payment_intent",
    status: "succeeded",
    amount: renewal.total,
    currency: "usd",
    metadata: { orderId: renewal.id },
  });
  ok(
    orderRow(renewal.id).status === "PAID" &&
      psql(`select "nextShipOn" from "Subscription" where id = '${fridgeSub}'`) === addDays(today, 180),
    "a successful charge moves the subscription to its next shipment",
  );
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
    metadata: { orderId: service.id },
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
