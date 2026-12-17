// Keeps secrets out of the Cloudflare Workers bundle.
//
// OpenNext copies the variables in .env, .env.production, .env.local and
// .env.production.local into the Worker it builds (.open-next/cloudflare/next-env.mjs),
// and that file is uploaded with the Worker. Secrets belong in Wrangler
// secrets when deployed and in .dev.vars for local previews, never in those files.
//
//   node scripts/cf-guard.mjs pre    before the build: those files hold only public settings
//   node scripts/cf-guard.mjs post   after the build and a dry run: nothing Wrangler would
//                                    upload holds a secret value, a live key or a signing secret
//
// Only variable names and file paths are printed, never values.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { parse } from "dotenv";

const ENV_FILES = [".env", ".env.production", ".env.local", ".env.production.local"];
// Public or non-secret settings that may be built into the Worker.
const PUBLIC = new Set(["NEXT_PUBLIC_SITE_URL", "SUPPORT_EMAIL", "PUREFLOW_ENV", "NEXT_TELEMETRY_DISABLED"]);
const SECRETS = [
  "AUTH_SECRET",
  "CRON_SECRET",
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "SEED_ADMIN_PASSWORD",
  "SEED_DEMO_PASSWORD",
];
// Shapes of credentials that must never be in the output, whoever's they are.
const SHAPES = [
  ["a live Stripe key", /\b[rs]k_live_[A-Za-z0-9]{10,}/],
  ["a webhook signing secret", /\bwhsec_[A-Za-z0-9+/=_-]{16,}/],
  ["a database URL with a password", /postgres(?:ql)?:\/\/[^\s"'`:/@]+:[^\s"'`@]+@/],
];

const fail = (lines) => {
  console.error(lines.join("\n"));
  process.exit(1);
};

const mode = process.argv[2];
if (mode === "pre") {
  const problems = [];
  for (const file of ENV_FILES) {
    if (!existsSync(file)) continue;
    const names = Object.keys(parse(readFileSync(file))).filter((name) => !PUBLIC.has(name));
    if (names.length) problems.push(`  ${file}: ${names.join(", ")}`);
  }
  if (problems.length) {
    fail([
      "The Workers build copies these files into the Worker, so they may hold only " + [...PUBLIC].join(", ") + ".",
      "Move the other variables to .dev.vars (local preview) or Wrangler secrets (deployed), or",
      "set them in the shell for the build:",
      ...problems,
    ]);
  }
  console.log("cf-guard: no secrets in the env files the Workers build copies");
} else if (mode === "post") {
  // What Wrangler uploads: the bundled Worker (written by wrangler deploy --dry-run --outdir),
  // its static assets, and the env file OpenNext builds in. Source maps aren't uploaded.
  const uploaded = [".wrangler/dry-run", ".open-next/assets", ".open-next/cloudflare/next-env.mjs"];
  for (const path of uploaded) {
    if (!existsSync(path)) fail([`cf-guard: ${path} not found; run the build and the dry run first`]);
  }
  const secrets = { ...(existsSync(".dev.vars") ? parse(readFileSync(".dev.vars")) : {}) };
  for (const name of SECRETS) if (process.env[name]) secrets[name] ??= process.env[name];
  const values = SECRETS.filter((name) => (secrets[name] ?? "").length >= 8).map((name) => [name, secrets[name]]);

  const found = new Map();
  const walk = (dir) => {
    for (const entry of statSync(dir).isDirectory() ? readdirSync(dir) : [""]) {
      const path = entry ? join(dir, entry) : dir;
      const stat = statSync(path);
      if (stat.isDirectory()) walk(path);
      else if (!path.endsWith(".map") && stat.size < 50_000_000) {
        const text = readFileSync(path, "latin1");
        for (const [name, value] of values) if (text.includes(value)) found.set(`${name}`, relative(".", path));
        for (const [label, re] of SHAPES) if (re.test(text)) found.set(label, relative(".", path));
      }
    }
  };
  uploaded.forEach(walk);
  if (found.size)
    fail(["cf-guard: secrets in the build output:", ...[...found].map(([what, path]) => `  ${what} in ${path}`)]);
  console.log(
    `cf-guard: no secrets in what Wrangler would upload (checked ${values.length} configured values and ${SHAPES.length} shapes)`,
  );
} else {
  fail(["usage: node scripts/cf-guard.mjs pre|post"]);
}
