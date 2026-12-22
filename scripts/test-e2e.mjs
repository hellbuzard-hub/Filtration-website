// End-to-end check of the storefront and cart, accounts, locations, the
// service area and the hub.
// Needs a running server (npm start), a migrated and seeded database with the
// demo customer, and Playwright available to Node.
//   BASE_URL=http://localhost:3123 node scripts/test-e2e.mjs
// It registers a throwaway customer, so run it against a fresh server: sign-up
// is rate limited to 5 a minute per IP.
import { execFileSync } from "node:child_process";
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
const psql = (sql) => execFileSync("psql", [dbUrl, "-At", "-c", sql]).toString().trim();
const ok = (c, m) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("ok -", m);
};

(async () => {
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
  ok((await p.title()).includes("Filtronix"), "Filtronix page title");
  const contact = p.locator('footer a[href^="mailto:"]');
  ok((await contact.getAttribute("href")) === "mailto:filtronix@proton.me", "Filtronix contact link");
  ok((await contact.innerText()) === "filtronix@proton.me", "Filtronix contact address");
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
    (await addLocation("Office", "1 Capitol Sq", "Columbus", "43215", "BUSINESS")).includes("shipped to you"),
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
    "Value and Best offered at the Dayton home",
  );
  ok(
    (await addFilter("Office", "MERV 13", "24 × 24 × 2", "RTU-1", "value")) === true,
    "Value and Best not offered at the Columbus office",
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
  await card.locator('[role=status]:has-text("Switched to Value")').waitFor();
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
    "forged Value outside the service area is refused",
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
    (await v("#billing-title").locator("..").innerText()).includes("Industrial service"),
    "billing shows the Industrial service visit",
  );
  await p.reload();
  await v('[role=tab]:has-text("Diner")').click();
  await v('button:has-text("End industrial service")').waitFor();
  ok(true, "Industrial service persists after reload");

  const sendService = (payload) =>
    p.evaluate(
      async ({ url, headers, body }) => {
        const h = { ...headers };
        delete h["content-length"];
        return (await fetch(url, { method: "POST", headers: h, body })).text();
      },
      { ...capturedService, body: JSON.stringify([payload]) },
    );
  const locId = (name) =>
    psql(
      `select l.id from "Location" l join "User" u on u.id = l."userId" where u.email = '${email}' and l.name = '${name}'`,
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
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
