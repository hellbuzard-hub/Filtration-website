import { test } from "node:test";
import assert from "node:assert/strict";
import { runtimeHost } from "@/lib/deployment";
import { clientIp, normalizeIp, UNKNOWN_CLIENT } from "@/lib/rate-limit";

const h = (headers: Record<string, string>) => new Headers(headers);

test("on Workers the address comes from CF-Connecting-IP only", () => {
  assert.equal(clientIp(h({ "cf-connecting-ip": "203.0.113.7" }), "workers"), "203.0.113.7");
  // Values a client can send itself are ignored there, whatever they say.
  const spoofed = { "x-forwarded-for": "198.51.100.1, 203.0.113.7", "x-real-ip": "198.51.100.2" };
  assert.equal(clientIp(h({ ...spoofed, "cf-connecting-ip": "203.0.113.7" }), "workers"), "203.0.113.7");
  assert.equal(clientIp(h(spoofed), "workers"), UNKNOWN_CLIENT);
});

test("on Workers a missing or malformed CF-Connecting-IP shares the fallback key", () => {
  for (const value of [
    "",
    "   ",
    "unknown",
    "localhost",
    "203.0.113.7, 198.51.100.1",
    "203.0.113.7:443",
    "256.1.1.1",
    "1.2.3",
    "01.2.3.4",
    "[2001:db8::1]",
    "2001:db8::1%eth0",
    "2001:db8::g",
    "1:2:3:4:5:6:7:8:9",
    "1".repeat(60),
  ]) {
    assert.equal(clientIp(h({ "cf-connecting-ip": value }), "workers"), UNKNOWN_CLIENT, JSON.stringify(value));
  }
  assert.equal(clientIp(h({}), "workers"), UNKNOWN_CLIENT);
});

test("one IPv6 address gets one key however it is written", () => {
  for (const value of ["2001:DB8::1", "2001:db8:0:0:0:0:0:1", " 2001:0db8::0001 "]) {
    assert.equal(clientIp(h({ "cf-connecting-ip": value }), "workers"), "2001:db8::1", value);
  }
  assert.equal(normalizeIp("::1"), "::1");
  assert.equal(normalizeIp("0.0.0.0"), "0.0.0.0");
  assert.equal(normalizeIp("255.255.255.255"), "255.255.255.255");
  assert.equal(normalizeIp(null), null);
});

test("on Node the Vercel headers are used as before", () => {
  assert.equal(clientIp(h({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" }), "node"), "203.0.113.7");
  assert.equal(clientIp(h({ "x-real-ip": "203.0.113.8" }), "node"), "203.0.113.8");
  assert.equal(clientIp(h({ "x-forwarded-for": " ", "x-real-ip": "203.0.113.8" }), "node"), "203.0.113.8");
  // Vercel doesn't set CF-Connecting-IP, so a value there came from the client.
  assert.equal(clientIp(h({ "cf-connecting-ip": "203.0.113.9" }), "node"), UNKNOWN_CLIENT);
  assert.equal(clientIp(h({}), "node"), UNKNOWN_CLIENT);
});

test("the host is detected from the runtime", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const headers = h({ "cf-connecting-ip": "203.0.113.7", "x-forwarded-for": "198.51.100.1" });
  try {
    assert.equal(runtimeHost(), "node");
    assert.equal(clientIp(headers), "198.51.100.1");
    Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Cloudflare-Workers" }, configurable: true });
    assert.equal(runtimeHost(), "workers");
    assert.equal(clientIp(headers), "203.0.113.7");
  } finally {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
  assert.equal(runtimeHost(), "node");
});
