import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { previousAttempt } from "@/lib/billing/rules";
import {
  notReadyMessage,
  paymentConfig,
  checkStripeKey,
  paymentLivemode,
  resetPaymentReadiness,
  webhookSecretHash,
} from "@/lib/payments/readiness";

// A stand-in for Stripe's API: each test sets what GET /v1/balance answers.
// No request leaves this machine, and the keys below are made up.
let answer: { status: number; body: unknown } = { status: 200, body: {} };
let hits = 0;
let server: Server;
let base = "";

before(async () => {
  server = createServer((req, res) => {
    hits++;
    res.writeHead(answer.status, { "content-type": "application/json" });
    res.end(JSON.stringify(answer.body));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const TEST_KEY = ["sk", "test", "51FakeKeyForUnitTests0000"].join("_");
const WEBHOOK = "whsec_FakeSigningSecretForTests00";
const balance = (livemode: boolean) => ({ status: 200, body: { object: "balance", livemode, available: [] } });
const stripeError = (status: number, type: string) => ({
  status,
  body: { error: { type, message: "Invalid API Key provided: sk_test_****0000" } },
});

function setEnv(env: { key?: string; secret?: string; apiBase?: string | null }) {
  const set = (name: string, value: string | undefined | null) => {
    if (value === undefined || value === null) delete process.env[name];
    else process.env[name] = value;
  };
  set("STRIPE_SECRET_KEY", env.key);
  set("STRIPE_WEBHOOK_SECRET", env.secret);
  set("STRIPE_API_BASE", env.apiBase === undefined ? base : env.apiBase);
}

beforeEach(() => {
  resetPaymentReadiness();
  hits = 0;
  answer = balance(false);
});

test("either secret missing keeps payments off, without asking Stripe", async () => {
  setEnv({ secret: WEBHOOK });
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "secret_key_missing" });
  setEnv({ key: "", secret: WEBHOOK });
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "secret_key_missing" });
  setEnv({ key: TEST_KEY });
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "webhook_secret_missing" });
  assert.equal(hits, 0);
});

test("malformed secrets keep payments off", async () => {
  for (const key of [
    "sk_test_short",
    ["pk", "test", "51FakeKeyForUnitTests0000"].join("_"), // publishable key
    ["rk", "test", "51FakeKeyForUnitTests0000"].join("_"), // restricted key
    ` ${TEST_KEY}`,
    `${TEST_KEY}\n`,
    `"${TEST_KEY}"`,
    "sk_prod_51FakeKeyForUnitTests0000",
  ]) {
    setEnv({ key, secret: WEBHOOK });
    assert.deepEqual(paymentConfig(), { ready: false, reason: "secret_key_malformed" }, JSON.stringify(key));
  }
  for (const secret of ["whsec_short", "whsec", `${WEBHOOK} `, ["sk", "test", "51FakeKeyForUnitTests0000"].join("_")]) {
    setEnv({ key: TEST_KEY, secret });
    assert.deepEqual(paymentConfig(), { ready: false, reason: "webhook_secret_malformed" }, JSON.stringify(secret));
  }
  assert.equal(hits, 0);
});

test("a live key is refused with the stripe-mock address", async () => {
  // Made up, and assembled so secret scanners don't mistake it for a real live key.
  setEnv({ key: ["sk", "live", "51FakeKeyForUnitTests0000"].join("_"), secret: WEBHOOK });
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "test_server_with_live_key" });
  assert.equal(paymentLivemode(), true);
  assert.equal(hits, 0);
});

test("payments are ready once Stripe accepts the key, and the answer is reused", async () => {
  setEnv({ key: TEST_KEY, secret: WEBHOOK });
  assert.deepEqual(paymentConfig(), { ready: true, livemode: false });
  assert.deepEqual(await checkStripeKey(), { ready: true, livemode: false });
  assert.deepEqual(await checkStripeKey(), { ready: true, livemode: false });
  assert.equal(hits, 1);
  assert.equal(paymentLivemode(), false);
});

test("checks at the same moment share one request to Stripe", async () => {
  setEnv({ key: TEST_KEY, secret: WEBHOOK });
  const results = await Promise.all(Array.from({ length: 5 }, () => checkStripeKey()));
  assert.ok(results.every((r) => r.ready));
  assert.equal(hits, 1);
});

test("a key Stripe refuses keeps payments off", async () => {
  setEnv({ key: TEST_KEY, secret: WEBHOOK });
  answer = stripeError(401, "invalid_request_error");
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "secret_key_rejected" });
  resetPaymentReadiness();
  answer = stripeError(403, "invalid_request_error");
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "secret_key_rejected" });
});

test("a key whose mode differs from what Stripe reports keeps payments off", async () => {
  setEnv({ key: TEST_KEY, secret: WEBHOOK });
  answer = balance(true);
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "mode_mismatch" });
});

test("Stripe out of reach pauses payments, and the next check asks again", async () => {
  setEnv({ key: TEST_KEY, secret: WEBHOOK, apiBase: "http://127.0.0.1:9" });
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "stripe_unreachable" });
  setEnv({ key: TEST_KEY, secret: WEBHOOK });
  assert.deepEqual(await checkStripeKey(), { ready: true, livemode: false });
});

test("a changed key is checked again", async () => {
  setEnv({ key: TEST_KEY, secret: WEBHOOK });
  assert.ok((await checkStripeKey()).ready);
  answer = stripeError(401, "invalid_request_error");
  setEnv({ key: ["sk", "test", "51AnotherFakeKeyForTests"].join("_"), secret: WEBHOOK });
  assert.deepEqual(await checkStripeKey(), { ready: false, reason: "secret_key_rejected" });
  assert.equal(hits, 2);
});

test("the signing secret is stored only as a hash, different for each secret", () => {
  const hash = webhookSecretHash(WEBHOOK);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.ok(!hash.includes("FakeSigning"));
  assert.notEqual(hash, webhookSecretHash(`${WEBHOOK}x`));
});

test("customers are told payment is off, or to try again when Stripe is out of reach", () => {
  assert.equal(notReadyMessage("secret_key_rejected"), "Online payment isn't switched on yet.");
  assert.equal(notReadyMessage("webhook_secret_missing"), "Online payment isn't switched on yet.");
  assert.match(notReadyMessage("stripe_unreachable"), /Try again in a few minutes/);
});

test("before a retry, the last attempt's payment decides what happens", () => {
  assert.equal(previousAttempt(null), "retry");
  assert.equal(previousAttempt("canceled"), "retry");
  // A success whose webhook is late is recorded, never charged again.
  assert.equal(previousAttempt("succeeded"), "paid");
  assert.equal(previousAttempt("processing"), "waiting");
  assert.equal(previousAttempt("requires_capture"), "waiting");
  assert.equal(previousAttempt("something_new"), "waiting");
  // Could still complete later: cancelled before the next attempt.
  assert.equal(previousAttempt("requires_payment_method"), "cancel");
  assert.equal(previousAttempt("requires_action"), "cancel");
  assert.equal(previousAttempt("requires_confirmation"), "cancel");
});
