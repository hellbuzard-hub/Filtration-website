// End-to-end check that checkout, saving a card and the billing run stay off
// unless both Stripe secrets are set, Stripe accepts the key and a webhook test
// event signed with the current secret has arrived; and that sandbox billing
// runs only where it is allowed and never against live payment data.
// Needs a built app (npm run build), the migrated and seeded database with the
// demo customer, and Playwright. It starts its own server for each setting on
// PORT (default 3124), so it can run next to the server test:e2e uses.
//   npm run test:readiness
// Stripe is played by stand-ins on this machine: one that accepts the key, one
// that refuses every key, one that reports the wrong mode, and a closed port. No request reaches
// Stripe, and the keys below are made up.
import { spawn, execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { config } from "dotenv";

const { chromium } = createRequire(import.meta.url)("playwright");
config({ path: ".env.local", quiet: true });
config({ quiet: true });

const port = Number(process.env.PORT || 3124);
const base = `http://localhost:${port}`;
const dbUrl = (process.env.DATABASE_URL || "").replace(/\?.*$/, "");
const { SEED_DEMO_EMAIL: demoEmail, SEED_DEMO_PASSWORD: demoPassword, CRON_SECRET: cronSecret } = process.env;
const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
if (!dbUrl || !demoEmail || !demoPassword || !cronSecret || !webhookSecret) {
  throw new Error("Set DATABASE_URL, SEED_DEMO_EMAIL, SEED_DEMO_PASSWORD, CRON_SECRET and STRIPE_WEBHOOK_SECRET");
}
const psql = (sql) => execFileSync("psql", [dbUrl, "-At", "-c", sql]).toString().trim();
const ok = (c, m) => {
  if (!c) throw new Error("FAIL: " + m);
  console.log("ok -", m);
};

// Stand-ins for Stripe's API.
function fakeStripe(status, body) {
  const server = createServer((req, res) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}
const refusing = await fakeStripe(401, {
  error: { type: "invalid_request_error", message: "Invalid API Key provided: sk_test_****0000" },
});
const wrongMode = await fakeStripe(200, { object: "balance", livemode: true, available: [], pending: [] });
const accepting = await fakeStripe(200, { object: "balance", livemode: false, available: [], pending: [] });
const at = (server) => `http://127.0.0.1:${server.address().port}`;

const TEST_KEY = ["sk", "test", "51FakeReadinessCheckKey000"].join("_");
// Made up, and assembled here so secret scanners don't mistake it for a real live key.
const FAKE_LIVE_KEY = ["sk", "live", "51FakeReadinessCheckKey000"].join("_");
const NEW_SECRET = `whsec_readiness${randomBytes(12).toString("hex")}`;
// The webhook test event for the configured secret has arrived (as the admin page records it).
const CHECK_ID = "readiness-webhook-check";
const secretHash = createHash("sha256").update(`pureflow:webhook-check:${webhookSecret}`).digest("hex");
const LIVE_ORDER = "readiness-live-order";

// "" counts as unset: Next.js doesn't fill a variable from .env.local if the environment has it.
const scenarios = [
  {
    name: "no secret key",
    env: { STRIPE_SECRET_KEY: "" },
    reason: "secret_key_missing",
    webhook: 503,
  },
  {
    name: "a publishable key in place of the secret key",
    env: { STRIPE_SECRET_KEY: ["pk", "test", "51FakeReadinessCheckKey000"].join("_") },
    reason: "secret_key_malformed",
    webhook: 503,
  },
  {
    name: "no webhook signing secret",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_WEBHOOK_SECRET: "" },
    reason: "webhook_secret_missing",
    webhook: 503,
  },
  {
    name: "a webhook secret with a space pasted in",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_WEBHOOK_SECRET: `${webhookSecret} ` },
    reason: "webhook_secret_malformed",
    webhook: 503,
  },
  {
    name: "a live key aimed at the local Stripe stand-in",
    env: { STRIPE_SECRET_KEY: FAKE_LIVE_KEY, STRIPE_API_BASE: at(refusing) },
    reason: "test_server_with_live_key",
    webhook: 503,
  },
  {
    name: "a live key on staging",
    env: { STRIPE_SECRET_KEY: FAKE_LIVE_KEY, STRIPE_API_BASE: "", PUREFLOW_ENV: "staging" },
    reason: "live_key_outside_production",
    // Refused before any event is read, and before Stripe is asked anything.
    webhook: 503,
  },
  {
    name: "a key Stripe refuses",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_API_BASE: at(refusing) },
    reason: "secret_key_rejected",
    // Signed events are still recorded: payments already made mustn't be lost.
    webhook: 200,
    forgeCardSetup: true,
  },
  {
    name: "a key in a different mode than Stripe reports",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_API_BASE: at(wrongMode) },
    reason: "mode_mismatch",
    webhook: 200,
  },
  {
    name: "Stripe out of reach",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_API_BASE: "http://127.0.0.1:9" },
    reason: "stripe_unreachable",
    webhook: 200,
    down: true,
  },
  {
    name: "a signing secret no test event has proved",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_API_BASE: at(accepting), STRIPE_WEBHOOK_SECRET: NEW_SECRET },
    reason: "webhook_unverified",
    webhook: 200,
  },
  {
    name: "sandbox keys on a database that holds live payments",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_API_BASE: at(accepting) },
    before: () =>
      psql(
        `insert into "Order" (id, "subtotalCents", "totalCents", livemode, "updatedAt") values ('${LIVE_ORDER}', 0, 0, true, now())`,
      ),
    after: () => psql(`delete from "Order" where id = '${LIVE_ORDER}'`),
    reason: "sandbox_keys_on_live_data",
    webhook: 200,
  },
  {
    name: "sandbox billing where it isn't allowed",
    env: { STRIPE_SECRET_KEY: TEST_KEY, STRIPE_API_BASE: at(accepting), ALLOW_SANDBOX_BILLING: "" },
    reason: "sandbox_billing_not_allowed",
    webhook: 200,
    paymentsOn: true,
  },
  {
    name: "sandbox billing on the production deployment",
    env: {
      STRIPE_SECRET_KEY: TEST_KEY,
      STRIPE_API_BASE: at(accepting),
      ALLOW_SANDBOX_BILLING: "true",
      PUREFLOW_ENV: "production",
    },
    reason: "sandbox_billing_on_production",
    webhook: 200,
    paymentsOn: true,
  },
  {
    name: "sandbox billing on Vercel's production deployment",
    env: {
      STRIPE_SECRET_KEY: TEST_KEY,
      STRIPE_API_BASE: at(accepting),
      ALLOW_SANDBOX_BILLING: "true",
      PUREFLOW_ENV: "staging",
      VERCEL_ENV: "production",
    },
    reason: "sandbox_billing_on_production",
    webhook: 200,
    paymentsOn: true,
  },
  {
    name: "sandbox billing where the deployment stage isn't set",
    env: {
      STRIPE_SECRET_KEY: TEST_KEY,
      STRIPE_API_BASE: at(accepting),
      ALLOW_SANDBOX_BILLING: "true",
      PUREFLOW_ENV: "",
    },
    reason: "sandbox_billing_stage_unset",
    webhook: 200,
    paymentsOn: true,
  },
];

async function startServer(env) {
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
    env: { ...process.env, ...env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
    // Its own process group, so stopping it also stops the worker that holds the port.
    detached: true,
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  for (let i = 0; i < 60; i++) {
    if (child.exitCode !== null) throw new Error(`server exited:\n${log}`);
    try {
      if ((await fetch(base + "/robots.txt")).ok) return { child, log: () => log };
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  child.kill();
  throw new Error(`server didn't start:\n${log}`);
}

async function stop(child) {
  if (child.exitCode === null) {
    const exited = new Promise((resolve) => child.once("exit", resolve));
    process.kill(-child.pid, "SIGTERM");
    await exited;
  }
  // Wait until the port is free for the next server.
  for (let i = 0; i < 40; i++) {
    try {
      await fetch(base + "/robots.txt");
    } catch {
      return;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`port ${port} is still in use`);
}

async function signedWebhook(type, secret) {
  const payload = JSON.stringify({
    id: `evt_readiness_${Date.now()}`,
    object: "event",
    type,
    api_version: "2026-11-18.endive",
    created: Math.floor(Date.now() / 1000),
    livemode: false,
    data: { object: { id: "cus_readiness", object: "customer" } },
  });
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return fetch(base + "/api/webhooks/stripe", {
    method: "POST",
    headers: { "content-type": "application/json", "stripe-signature": `t=${t},v1=${v1}` },
    body: payload,
  });
}

const orderCount = () => Number(psql(`select count(*) from "Order"`));
const inUse = await fetch(base + "/robots.txt").then(
  () => true,
  () => false,
);
if (inUse) throw new Error(`Something is already serving ${base}; set PORT to a free port`);
const browser = await chromium.launch();
let failed = false;
psql(`delete from "WebhookCheck" where id = '${CHECK_ID}'`);
psql(
  `insert into "WebhookCheck" (id, nonce, "secretHash", livemode, "verifiedAt") values ('${CHECK_ID}', '${randomBytes(24).toString("base64url")}', '${secretHash}', false, now())`,
);

for (const s of scenarios) {
  console.log(`# ${s.name}`);
  psql(`DELETE FROM "RateLimit"`);
  s.before?.();
  const server = await startServer(s.env);
  try {
    const ordersBefore = orderCount();
    const off = s.down ? "We can't reach our payment provider" : "Online payment isn't switched on yet.";

    const checkout = await fetch(base + "/api/checkout", {
      method: "POST",
      headers: { origin: base, "content-type": "application/json" },
      body: JSON.stringify({ items: [{ sku: "PF-RO-SET3", quantity: 1, mode: "once" }], expectedTotalCents: 1 }),
    });
    const checkoutBody = await checkout.json();
    if (s.paymentsOn) {
      // Past the readiness gate: refused only because the expected total is wrong.
      ok(checkout.status === 409, `${s.name}: checkout stays on (${checkout.status})`);
    } else {
      ok(
        checkout.status === 503 && checkoutBody.error.startsWith(off),
        `${s.name}: checkout refused (${checkout.status})`,
      );
    }

    const billing = await fetch(base + "/api/billing/run", {
      method: "POST",
      headers: { authorization: `Bearer ${cronSecret}` },
    });
    const billingBody = await billing.json();
    ok(billing.status === 503 && billingBody.reason === s.reason, `${s.name}: billing run skipped (${s.reason})`);
    ok(!JSON.stringify(billingBody).includes("sk_"), `${s.name}: no key in the billing answer`);

    const signingSecret = s.env.STRIPE_WEBHOOK_SECRET ?? webhookSecret;
    const webhook = await signedWebhook("customer.created", signingSecret || "whsec_unset");
    ok(webhook.status === s.webhook, `${s.name}: webhook answers ${s.webhook}`);
    if (s.webhook === 200) {
      const bad = await signedWebhook("customer.created", "whsec_not_the_real_secret_000");
      ok(bad.status === 400, `${s.name}: webhook still checks signatures`);
    }

    const p = await browser.newPage();
    await p.goto(base + "/account/login?callbackUrl=/account");
    // Next.js can keep a hidden copy of a page mounted: only use visible fields.
    const field = (sel) => p.locator(sel).filter({ visible: true }).first();
    await field("#f-email").fill(demoEmail);
    await field("#f-password").fill(demoPassword);
    await field("button[type=submit]").click();
    await p.waitForURL((u) => u.pathname === "/account");
    const button = p.locator("#payment form button[type=submit]");
    if (s.paymentsOn) {
      ok(
        (await button.isEnabled()) && (await p.locator("[data-testid=card-setup-unavailable]").count()) === 0,
        `${s.name}: saving a card stays on`,
      );
    } else {
      ok(await button.isDisabled(), `${s.name}: card button is off`);
      ok(
        (await p.locator("[data-testid=card-setup-unavailable]").innerText()).startsWith(off),
        `${s.name}: account says why`,
      );
      if (s.forgeCardSetup) {
        // Turn the button back on in the browser: the server still refuses.
        await button.evaluate((b) => b.removeAttribute("disabled"));
        await button.click();
        await p.locator('#payment [role=alert]:has-text("isn\'t switched on yet")').waitFor();
        ok(p.url().startsWith(base), `${s.name}: card setup refused on the server`);
      }
      // The cart lives in the browser, so the Pay button is checked there.
      await p.goto(base + "/products/pleated-air-filter-merv-8?sku=PF-AF-16X25X1-M8");
      await p.locator('label:has-text("One time")').filter({ visible: true }).first().click();
      await p.locator('button:has-text("Add to cart")').filter({ visible: true }).first().click();
      await p.goto(base + "/checkout");
      const pay = p
        .locator(`button:has-text("${s.down ? "Payment is unavailable right now" : "Payment isn't switched on yet"}")`)
        .filter({ visible: true });
      await pay.waitFor();
      ok(await pay.isDisabled(), `${s.name}: the Pay button is off`);
    }
    await p.close();

    ok(orderCount() === ordersBefore, `${s.name}: no orders created`);
    const log = server.log();
    ok(
      !log.includes(s.env.STRIPE_SECRET_KEY || "sk_test_51Fake") &&
        !log.includes(webhookSecret) &&
        !log.includes(NEW_SECRET),
      `${s.name}: neither secret appears in the log`,
    );
  } catch (err) {
    failed = true;
    console.error(err.message);
    console.error("--- server log ---\n" + server.log());
  } finally {
    await stop(server.child);
    s.after?.();
  }
  if (failed) break;
}

await browser.close();
refusing.close();
wrongMode.close();
accepting.close();
psql(`delete from "WebhookCheck" where id = '${CHECK_ID}'`);
psql(`DELETE FROM "RateLimit"`);
if (failed) process.exit(1);
