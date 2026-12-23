// End-to-end check of the storefront, accounts, locations, the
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
  // On its own page, because the browser logs a missing page as an error.
  const other = await b.newPage();
  await other.goto(base + "/no-such-page");
  ok(
    (await other.title()) === "Page not found | Filtronix" &&
      (await other.locator("h1").innerText()).includes("doesn't exist"),
    "an unknown address shows the site's own page",
  );
  await other.goto(base + "/account/subscriptions");
  await other.waitForURL((u) => u.pathname === "/account/login");
  ok(true, "hub requires sign-in");
  await other.setViewportSize({ width: 320, height: 640 });
  await other.goto(base + "/");
  ok(
    await other
      .locator('table:has(caption:text("Prices by MERV rating"))')
      .evaluate((t) => t.parentElement.scrollWidth <= t.parentElement.clientWidth),
    "plan prices fit a small phone",
  );
  ok(
    (await other.locator("text=/smoke detector/i").count()) === 0,
    "smoke detector batteries stay hidden while they're switched off",
  );
  await other.close();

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
    (await v("label:has(input[name^=size]:checked)").innerText()).includes("16 × 25"),
    "product page opens on the size from the link",
  );
  await v('a:has-text("MERV 13")').click();
  await p.waitForURL((u) => u.searchParams.get("sku") === "PF-AF-16X25X1-M13");
  await v('[data-testid=spec-plate]:has-text("PF-AF-16X25X1-M13")').waitFor();
  ok(true, "switching MERV keeps the size");

  const text = (sel) => v(sel).innerText();
  ok((await text("[data-testid=visit-price]")).startsWith("$59.00"), "a MERV 13 filter shows the Base visit price");
  ok((await p.locator("text=/add to cart|shipping/i").filter({ visible: true }).count()) === 0, "no cart or shipping");
  ok(
    (await p
      .locator("[data-testid=outside-area] a")
      .filter({ visible: true })
      .evaluateAll((a) => a.every((x) => x.href.startsWith("https://") && x.rel.includes("noopener")))) &&
      (await v("[data-testid=outside-area]").innerText()).includes("not from Filtronix"),
    "links to companies that ship say you buy from them",
  );
  ok(
    (await v('a:has-text("Have us install it")').getAttribute("href")) ===
      "/account/subscriptions/new?sku=PF-AF-16X25X1-M13",
    "install link carries the chosen option",
  );

  // ─────────── Accounts and the hub ───────────
  async function saveLocation(name, line1, city, zip, kind = "HOME") {
    if (kind === "BUSINESS") await v('label:has-text("Business")').click();
    await v("#loc-name").fill(name);
    await v("#loc-line1").fill(line1);
    await v("#loc-city").fill(city);
    await v("#loc-postalCode").fill(zip);
    const hint = await v("[role=status]").innerText();
    await v('button:has-text("Save location")').click();
    return hint;
  }
  async function addLocation(name, ...rest) {
    await p.goto(base + "/account/locations/new");
    const hint = await saveLocation(name, ...rest);
    await p.waitForURL(atHub);
    await v(`[role=tab]:has-text("${name}")`).waitFor();
    return hint;
  }

  // A new customer clicks through from the product page. No page loads here: Next.js keeps recent
  // pages in memory, and an old copy must not get in the way.
  const email = `e2e${Date.now()}@example.com`;
  const password = "Filters2026x";
  await v('a:has-text("Have us install it")').click();
  await v('a:has-text("Create an account")').click();
  await v("#f-name").fill("Test Customer");
  await v("#f-email").fill(email);
  await v("#f-password").fill(password);
  await v("button[type=submit]").click();
  await v("#loc-name").waitFor();
  ok(true, "a new customer is asked for the address first");
  await v('header a:has-text("My filters")').click();
  await v('main a:has-text("Add a location")').waitFor();
  ok(true, "new account starts with an empty hub");
  await p.goBack();
  await v("#loc-name").waitFor();
  ok(
    (await saveLocation("Home", "100 Main St", "Dayton", "45402")).startsWith("Good news"),
    "Dayton ZIP is in the visit area",
  );
  await v("#sub-variant").waitFor();
  ok(
    (await v("#sub-variant").evaluate((s) => s.selectedOptions[0].text)).startsWith("16 × 25 × 1"),
    "the filter picked on the product page is kept through sign-up and the first address",
  );
  await v("#sub-label").fill("Upstairs return");
  await v('button:has-text("Add filter")').click();
  await v('h3:text-is("Upstairs return")').waitFor();
  await v('main a:has-text("Add a filter")').click();
  await v("#sub-label").fill("Basement return");
  await v('button:has-text("Add filter")').click();
  await v('h3:text-is("Basement return")').waitFor();
  ok(true, "filters show in the hub as soon as they're added");

  ok(
    (await addLocation("Office", "1 Capitol Sq", "Columbus", "43215", "BUSINESS")).includes(
      "don't visit this ZIP code",
    ),
    "Columbus ZIP is outside the visit area",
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
    await v(`label:has(input[name=plan][value=${plan}])`).click();
    await v('button:has-text("Add filter")').click();
    await p.waitForURL(atHub);
    await v(`h3:text-is("${label}")`).waitFor();
    return true;
  }
  ok(
    (await addFilter("Home", "MERV 11", "20 × 25 × 1", "Furnace return", "best")) === true,
    "Value and Best offered at the Dayton home",
  );
  await p.goto(base + "/account/subscriptions/new");
  await v("#sub-location").selectOption({ label: "Office" });
  ok(
    (await v('button:has-text("Add filter")').isDisabled()) && (await v("[data-testid=outside-area]").isVisible()),
    "no plans at the Columbus office, with links to companies that ship",
  );
  // A filter saved while we still shipped: it has no plan now.
  psql(
    `insert into "Subscription" (id, "locationId", "variantId", label, plan, "intervalDays", "installedOn", "nextShipOn", "updatedAt") select 'e2eoffice${Date.now()}', l.id, v.id, 'RTU-1', 'VALUE', 90, current_date, current_date + 83, now() from "Location" l join "User" u on u.id = l."userId", "Variant" v where u.email = '${email}' and l.name = 'Office' and v.sku = 'PF-AF-24X24X2-M13'`,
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
  // Every air filter at this home is due the same day, so the visit is a Value one.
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
  const office = await v('li:has(h3:text-is("RTU-1"))').innerText();
  ok(
    office.includes("No charge") || office.includes("Nothing is scheduled or charged"),
    "an old shipped filter outside the area is not scheduled or charged",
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
    (await send({ type: "setPlan", id: subId(email, "Furnace return"), plan: "value" })).includes("isn't offered"),
    "the old shipped plan can't be chosen",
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
  await v('main a:has-text("Add a filter")').click();
  await v("#sub-location").waitFor();
  ok(
    (await v("#sub-location").evaluate((s) => s.selectedOptions[0].text)) === "Diner",
    "adding a filter starts at the location on screen",
  );
  await addFilter("Diner", "MERV 8", "24 × 24 × 2", "Dining room", "good");
  ok(
    (await addFilter("Diner", "Ice machine", "i2000", "Ice machine", "best")) === true,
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
  const dining = v('li:has(h3:text-is("Dining room"))');
  await dining.locator("input[type=number]").fill("101");
  await p.keyboard.press("Tab");
  await dining.locator('[role=status]:has-text("larger than our standard plans")').waitFor();
  ok(
    snapshot(subId(email, "Dining room")).endsWith("|INDUSTRIAL|1"),
    "more than 100 air filters at an industrial site is refused",
  );
  ok(
    (await dining.locator("input[type=number]").inputValue()) === "1",
    "a refused quantity goes back to the saved number",
  );

  // ── Signed-in customers and the sign-in pages ──
  await p.goto(base + "/account/register");
  await p.waitForURL((u) => u.pathname === "/account");
  ok(true, "a signed-in customer skips sign-up");
  await p.goto(base + "/admin");
  await v("#f-email").waitFor();
  ok(true, "a customer at /admin gets the sign-in form, not a redirect loop");

  // ── Sign out, wrong password, then the demo customer on the same computer ──
  // Clicks again, not page loads: nothing kept in memory may reach the next customer.
  await v('header a:has-text("My filters")').click();
  await v('[role=tab]:has-text("Office")').waitFor();
  await v('main a:text-is("Account")').click();
  await v('button:has-text("Sign out")').click();
  await p.waitForURL((u) => u.pathname === "/");
  await v('header a:has-text("My filters")').click();
  await v("#f-email").fill(demoEmail);
  await v("#f-password").fill("wrong-password-1");
  await v("button[type=submit]").click();
  await v("form [role=alert]").waitFor();
  ok((await v("form [role=alert]").innerText()).includes("don't match"), "wrong password rejected");
  await v("#f-password").fill(demoPassword);
  await v("button[type=submit]").click();
  await p.waitForURL(atHub);
  await v("[role=tab]").waitFor();
  const demoTabs = await p.locator("[role=tab]").filter({ visible: true }).allInnerTexts();
  ok(
    demoTabs.length === 3 && demoTabs.some((t) => t.startsWith("Riverside Diner")),
    "the next customer sees their own 3 locations " + JSON.stringify(demoTabs),
  );

  ok(errors.length === 0, "no console errors " + JSON.stringify(errors));
  await b.close();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
