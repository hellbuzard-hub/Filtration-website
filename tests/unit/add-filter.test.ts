import { test } from "node:test";
import assert from "node:assert/strict";
import { addFilterUrl, readChoice, signUpUrl } from "@/lib/subscriptions/add-filter";
import { safeCallbackUrl } from "@/lib/safe-redirect";

const paramsOf = (url: string) => Object.fromEntries(new URL(url, "http://localhost").searchParams);

test("the filter and plan a visitor picked survive sign-in and sign-up", () => {
  const picked = { sku: "PF-AF-16X25X1-M13", plan: "best" } as const;
  const url = addFilterUrl(picked);
  assert.equal(url, "/account/subscriptions/new?sku=PF-AF-16X25X1-M13&plan=best");
  assert.equal(safeCallbackUrl(url), url, "through sign-in and sign-up");
  assert.deepEqual(readChoice(paramsOf(url)), picked, "back on the form");
  assert.equal(
    new URL(signUpUrl(picked), "http://localhost").searchParams.get("callbackUrl"),
    url,
    "from a plan button",
  );
  assert.equal(addFilterUrl(), "/account/subscriptions/new");
});

test("a malformed choice is dropped, not passed on", () => {
  assert.deepEqual(readChoice({ sku: "<script>", plan: "platinum", location: "../admin" }), {});
  assert.deepEqual(readChoice({ sku: ["PF-1", "PF-2"], plan: undefined }), {});
  assert.deepEqual(readChoice({ plan: "industrial" }), {}, "nobody picks industrial per filter");
});
