import assert from "node:assert/strict";
import test from "node:test";
import worker from "./worker.mjs";

const secret = "x".repeat(32);
const summary = { paid: 0, failed: 0, waiting: 0, skipped: 0, flagged: 0 };
const event = (iso) => ({ scheduledTime: Date.parse(iso) });
const due = event("2026-01-07T11:00Z");

function setup(reply = () => Response.json(summary)) {
  const calls = [];
  const env = {
    BILLING_ENABLED: "true",
    CRON_SECRET: secret,
    STOREFRONT: {
      async fetch(request) {
        calls.push(request);
        return reply();
      },
    },
  };
  return { calls, env };
}

test("disabled or incomplete configuration cannot initiate billing", async () => {
  const { calls, env } = setup();
  for (const value of [undefined, "false", "1", true]) {
    await worker.scheduled(due, { ...env, BILLING_ENABLED: value });
  }
  for (const value of [undefined, "", "x".repeat(31), " ".repeat(32)]) {
    await assert.rejects(worker.scheduled(due, { ...env, CRON_SECRET: value }), /configuration/);
  }
  await assert.rejects(worker.scheduled(due, { ...env, STOREFRONT: undefined }), /configuration/);
  await assert.rejects(worker.scheduled({}, env), /scheduled time/);
  assert.equal(calls.length, 0);
});

test("only 6 am New York time runs, including both clock changes", async () => {
  for (const [day, hour] of [
    ["2026-03-07", "11"],
    ["2026-03-08", "10"],
    ["2026-10-31", "10"],
    ["2026-11-01", "11"],
  ]) {
    const { calls, env } = setup();
    for (const utc of ["10", "11"]) {
      const before = calls.length;
      await worker.scheduled(event(`${day}T${utc}:00Z`), env);
      assert.equal(calls.length - before, Number(utc === hour));
      await worker.scheduled(event(`${day}T${utc}:01Z`), env);
    }
    assert.equal(calls.length, 1);
    const [req] = calls;
    assert.equal(req.url, "https://pureflow.internal/api/billing/run");
    assert.equal(req.method, "POST");
    assert.equal(req.redirect, "manual");
    assert.equal(req.headers.get("authorization"), `Bearer ${secret}`);
  }
});

test("redirects, failures and unexpected responses fail without retries or body disclosure", async () => {
  for (const status of [200, 302, 401, 503]) {
    const { env, calls } = setup(() => new Response(secret, { status }));
    await assert.rejects(worker.scheduled(due, env), {
      message: status === 200 ? "Invalid billing summary" : `Billing returned HTTP ${status}`,
    });
    assert.equal(calls.length, 1);
  }
});
