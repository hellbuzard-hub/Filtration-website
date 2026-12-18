import assert from "node:assert/strict";
import test from "node:test";
import { checkStore } from "./smoke.mjs";

const local = "http://localhost:8787";

function fixture(url, options) {
  assert.equal(options.redirect, "manual");
  const path = url.pathname;
  if (path === "/_next/static/a.js") return new Response("", { headers: { "content-type": "text/javascript" } });
  if (path.startsWith("/admin") || (path.startsWith("/account") && path !== "/account/login")) {
    return Response.redirect(new URL("/account/login", url), 307);
  }
  assert.ok(!path.startsWith("/api/"));
  return new Response(
    'Filtronix Customer support <a href="mailto:a@b.co"><a href="/products/f"><script src="/_next/static/a.js">',
    { headers: { "content-type": "text/html", "content-security-policy": "frame-ancestors 'none'" } },
  );
}

test("accepts protected pages and loaded storefront assets", async () => {
  await checkStore(local, fixture);
});

test("refuses arbitrary targets and credential-bearing URLs before making a request", async () => {
  for (const url of ["https://example.com", local + "/?token=example", "http://user@localhost"]) {
    await assert.rejects(checkStore(url, fixture), /Use a local|origin only/);
  }
});

test("fails if an admin page leaks or redirects to the old host", async () => {
  for (const reply of [new Response("admin"), Response.redirect("https://example.com/account/login")]) {
    await assert.rejects(
      checkStore(local, (url, opts) => (url.pathname === "/admin" ? reply : fixture(url, opts))),
      /redirect from \/admin/,
    );
  }
});
