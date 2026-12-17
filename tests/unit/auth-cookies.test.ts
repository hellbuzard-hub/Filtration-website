import { test } from "node:test";
import assert from "node:assert/strict";
import { authConfig, secureCookiesFor } from "@/auth.config";

test("session cookies are Secure for every remote site", () => {
  for (const url of [
    "https://pureflow-filtration.vercel.app",
    "https://pureflow-filtration-staging.example.workers.dev",
    "https://localhost:8787",
    // Plain http off a loopback address still gets Secure cookies (and can't sign in).
    "http://pureflow.example.com",
    "http://localhost.example.com",
    "http://127.0.0.2:8787",
    "http://192.168.1.20:3000",
  ]) {
    assert.equal(secureCookiesFor(url), true, url);
  }
});

test("a missing or unreadable site address counts as remote", () => {
  for (const url of [undefined, "", "localhost:8787", "not a url"])
    assert.equal(secureCookiesFor(url), true, String(url));
});

test("only a plain-http loopback preview drops the Secure flag", () => {
  for (const url of ["http://localhost:8787", "http://127.0.0.1:3123", "http://[::1]:8787", "http://localhost"]) {
    assert.equal(secureCookiesFor(url), false, url);
  }
});

test("the proxy and the server share one cookie setting", () => {
  // src/proxy.ts uses authConfig as is, and src/auth.ts spreads it, so both
  // read the session from the same cookie names.
  assert.equal(authConfig.useSecureCookies, secureCookiesFor(process.env.NEXT_PUBLIC_SITE_URL));
});
