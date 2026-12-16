import { test } from "node:test";
import assert from "node:assert/strict";
import { safeCallbackUrl } from "@/lib/safe-redirect";

test("keeps same-origin relative paths", () => {
  assert.equal(safeCallbackUrl("/admin/orders?review=1"), "/admin/orders?review=1");
});

test("reduces absolute URLs to their path (no open redirect)", () => {
  assert.equal(safeCallbackUrl("http://localhost:3000/admin"), "/admin");
  assert.equal(safeCallbackUrl("https://evil.example/steal?x=1"), "/steal?x=1");
});

test("rejects protocol-relative, backslash, scheme and control-character tricks", () => {
  for (const bad of [
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "data:text/html,x",
    "/a\nb",
    "admin",
    "",
    42,
    null,
    "/" + "a".repeat(400),
  ]) {
    assert.equal(safeCallbackUrl(bad), "/account", String(bad));
  }
});

test("never bounces back to the auth pages", () => {
  assert.equal(safeCallbackUrl("/account/login?callbackUrl=/admin"), "/account");
  assert.equal(safeCallbackUrl("/account/register"), "/account");
  assert.equal(safeCallbackUrl("/account/login", "/"), "/");
});
