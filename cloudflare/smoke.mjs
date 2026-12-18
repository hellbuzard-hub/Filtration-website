import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

// Anonymous checks only. Never follow a redirect, submit an order, or invoke the billing route.
export async function checkStore(url, request = fetch) {
  const base = new URL(url);
  const local = base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  const staging =
    base.protocol === "https:" && /^pureflow-filtration-staging\.[a-z0-9-]+\.workers\.dev$/.test(base.host);
  assert.ok(local || staging, "Use a local preview or the Filtronix staging Worker");
  assert.equal(base.href, base.origin + "/", "Provide the origin only, without credentials, path or query");

  const get = (path) => request(new URL(path, base), { redirect: "manual", signal: AbortSignal.timeout(30000) });
  for (const path of ["/", "/shop/air", "/shop/water", "/shop/industrial", "/support", "/account/login"]) {
    const res = await get(path);
    assert.equal(res.status, 200, `${path} did not load`);
    assert.match(res.headers.get("content-type") ?? "", /text\/html/i, path);
    assert.ok(res.headers.get("content-security-policy")?.includes("frame-ancestors 'none'"), `Missing CSP on ${path}`);
    const page = await res.text();
    assert.ok(/Filtronix/i.test(page), `Missing storefront on ${path}`);
    if (path.startsWith("/shop/")) assert.ok(page.includes('href="/products/'), `No products on ${path}`);
    if (path === "/" || path === "/support") {
      const expected = "filtronix@proton.me";
      const links = [...page.matchAll(/href="mailto:([^"]*)"/g)].map((match) => match[1]);
      assert.deepEqual(links, path === "/" ? [expected] : [expected, expected], `Wrong business email on ${path}`);
    }
    if (path === "/support") {
      assert.ok(page.includes("Customer support"), "Missing support page");
    }
    if (path === "/") {
      const src = page.match(/src="(\/_next\/static\/[^"]+\.js(?:\?[^"]*)?)"/)?.[1];
      assert.ok(src, "Missing script tag");
      const asset = await get(src.replaceAll("&amp;", "&"));
      assert.equal(asset.status, 200, "Static script not served");
      assert.match(asset.headers.get("content-type") ?? "", /javascript/i);
      await asset.body?.cancel();
    }
  }

  for (const path of ["/account/orders", "/account/subscriptions", "/admin", "/admin/payments"]) {
    const res = await get(path);
    await res.body?.cancel();
    assert.ok([302, 303, 307, 308].includes(res.status), `Expected a login redirect from ${path}`);
    const target = new URL(res.headers.get("location") ?? "", base);
    assert.ok(
      target.origin === base.origin && target.pathname === "/account/login",
      `Unexpected redirect from ${path}`,
    );
    assert.ok(!/\bpublic\b/i.test(res.headers.get("cache-control") ?? ""), `Public redirect cache on ${path}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await checkStore(process.argv[2] ?? "http://localhost:8787");
  console.log("Storefront, static script, catalog, support and logged-out access checks passed.");
}
