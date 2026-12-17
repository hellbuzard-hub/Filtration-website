// Build command on Vercel (npm run vercel-build).
// Catalog pages are prerendered from the database, so a production build first
// applies pending migrations and the idempotent seed. Preview builds skip both:
// unless Neon preview branches are switched on they share the production
// database, and an unmerged branch must not change its schema.
import { execFileSync } from "node:child_process";

const run = (...args) => execFileSync("npx", args, { stdio: "inherit" });

if (process.env.VERCEL_ENV === "production") {
  run("prisma", "migrate", "deploy");
  run("prisma", "db", "seed");
} else {
  console.log(`VERCEL_ENV=${process.env.VERCEL_ENV ?? "unset"}: skipping migrations and seed`);
}
run("next", "build");
