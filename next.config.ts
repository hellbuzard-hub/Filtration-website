import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Only force https sub-requests when the site is actually served over https
// (avoids breaking `next start` on http://localhost).
const isHttps = (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://");
// Set by npm run cf:build. The Workers build uses the Prisma client generated
// for workerd (see prisma/schema.prisma); every other build uses the Node.js one.
const forWorkers = process.env.PUREFLOW_BUILD_TARGET === "cloudflare";

/**
 * Content Security Policy.
 *
 * - Payments use hosted Stripe Checkout (a redirect), so no Stripe JS or iframes
 *   are loaded on our origin; checkout.stripe.com is only allowed as a
 *   navigation/form target.
 * - Images are served from this origin only: no third-party image hosts.
 * - 'unsafe-inline' for scripts is needed by Next's inline bootstrap when pages
 *   are statically rendered. Combined with SRI hashes on every bundled script
 *   (experimental.sri) and no third-party script origins, the remaining attack
 *   surface is injected inline script — which React's output escaping and our
 *   zod sanitisation guard against. To drop 'unsafe-inline' entirely, switch to
 *   per-request nonces in proxy.ts (forces dynamic rendering of every page).
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws: wss:" : ""}`,
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
  "frame-ancestors 'none'",
  ...(isHttps ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Turbopack's Wasm loader makes the file tracer list every file in the
  // project, and OpenNext then bundles each traced .wasm, and @vercel/og if it
  // is traced, into the Worker. The site uses neither: only the Prisma query
  // compiler, which Turbopack copies into .next/server/chunks.
  ...(forWorkers && {
    outputFileTracingExcludes: { "/**": ["node_modules/**/*.wasm", "node_modules/next/dist/compiled/@vercel/og/**"] },
  }),
  // Cache Components and partial prefetching stay off on this branch: OpenNext
  // can't render them on Workers yet (every page hung), and the Node build
  // matches the Worker so CI tests what is deployed. Catalog reads use
  // unstable_cache instead (src/lib/data/catalog.ts). Signed-in pages stay
  // dynamic because they read the session through connection().
  poweredByHeader: false,
  experimental: {
    sri: { algorithm: "sha256" },
    // Enables forbidden()/unauthorized() — used by requireAdmin().
    authInterrupts: true,
  },
  turbopack: {
    ...(forWorkers && {
      resolveAlias: { "@/generated/prisma/client": "./src/generated/prisma-workerd/client.ts" },
    }),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Never cache authenticated/admin surfaces in shared caches.
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/account/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/checkout/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
};

export default nextConfig;
