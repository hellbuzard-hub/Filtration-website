/** Where this server runs. */
export type DeploymentStage = "production" | "staging" | "development";

const STAGES: ReadonlySet<string> = new Set(["production", "staging", "development"]);

/**
 * The deployment's stage, the same on any host: PUREFLOW_ENV, set to
 * production, staging or development. Vercel's VERCEL_ENV=production also
 * counts as production, and production wins when either says so.
 *
 * Null when PUREFLOW_ENV is unset or misspelled. The payment guards treat
 * that as unsafe for both: live keys need production, and sandbox charges
 * need staging or development.
 */
export function deploymentStage(): DeploymentStage | null {
  const stage = process.env.PUREFLOW_ENV ?? "";
  if (stage === "production" || process.env.VERCEL_ENV === "production") return "production";
  return STAGES.has(stage) ? (stage as DeploymentStage) : null;
}

/** The runtime serving this request: Cloudflare's workerd, or Node.js (Vercel, next start). */
export type RuntimeHost = "workers" | "node";

export function runtimeHost(): RuntimeHost {
  return typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers" ? "workers" : "node";
}
