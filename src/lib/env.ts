import "server-only";
import { z } from "zod";

/**
 * Server-side environment, validated with zod on first access.
 * Values are read lazily so `next build` works without secrets present;
 * the first request that needs a missing secret fails loudly instead of
 * running with an undefined key.
 */
const serverSchema = z.object({
  DATABASE_URL: z.string().url(),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
  /** Local testing only: send Stripe API calls to stripe-mock instead of api.stripe.com. */
  STRIPE_API_BASE: z.string().url().optional(),
  /** Bearer token the scheduler sends to /api/billing/run. */
  CRON_SECRET: z.string().min(32, "CRON_SECRET must be at least 32 characters"),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("http://localhost:3000"),
});

type ServerEnv = z.infer<typeof serverSchema>;

export function env<K extends keyof ServerEnv>(key: K): ServerEnv[K] {
  const field = serverSchema.shape[key];
  const parsed = field.safeParse(process.env[key]);
  if (!parsed.success) {
    throw new Error(
      `Invalid or missing environment variable ${key}: ${parsed.error.issues
        .map((i) => i.message)
        .join(", ")}. See .env.example.`,
    );
  }
  return parsed.data as ServerEnv[K];
}
