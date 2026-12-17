// OpenNext configuration for the Cloudflare Workers build (npm run cf:build).
// See README, "Cloudflare Workers (staging)".
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default defineCloudflareConfig({
  // Prerendered pages are served from the Worker's own static assets, so no
  // KV namespace, R2 bucket or D1 database is needed. The cost: the catalog's
  // hourly revalidation doesn't refresh those pages; they change on the next
  // build. Dynamic parts (cart, account, checkout, prices at checkout) are
  // always read from the database.
  incrementalCache: staticAssetsIncrementalCache,
  // Must stay off with Partial Prerendering.
  enableCacheInterception: false,
});
