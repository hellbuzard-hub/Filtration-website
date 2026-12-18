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
  const contact = '<a href="mailto:filtronix@proton.me">filtronix@proton.me</a>';
  const links = path === "/support" ? contact + contact : contact;
  const html = `Filtronix Customer support ${links}<a href="/products/f"><script src="/_next/static/a.js">`;
  const headers = { "content-type": "text/html", "content-security-policy": "frame-ancestors 'none'" };
  return new Response(html, { headers });
}

test("accepts protected pages and loaded storefront assets", async () => {
  await checkStore(local, fixture);
});

test("rejects a stale business email in the footer or support section", async () => {
  for (const path of ["/", "/support"]) {
    const stale = async (url, options) => {
      const response = fixture(url, options);
      if (url.pathname !== path) return response;
      const page = (await response.text()).replace("mailto:filtronix@proton.me", "mailto:old@example.com");
      return new Response(page, { headers: response.headers });
    };
    await assert.rejects(checkStore(local, stale), /Wrong business email/);
  }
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
