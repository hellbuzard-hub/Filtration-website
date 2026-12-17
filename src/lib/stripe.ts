import "server-only";
import Stripe from "stripe";
import { env } from "./env";

let client: Stripe | undefined;

/** Whether a Stripe key is set. Pages use this to say payment isn't set up yet instead of failing. */
export const stripeConfigured = () => /^sk_(test|live)_\w+/.test(process.env.STRIPE_SECRET_KEY ?? "");

/**
 * The Stripe client, created on first use so builds don't need the key.
 * STRIPE_API_BASE points it at stripe-mock for local tests and CI; it's
 * refused with a live key so a misconfigured server can't send live charges
 * anywhere but Stripe.
 */
export function stripe(): Stripe {
  if (client) return client;
  const key = env("STRIPE_SECRET_KEY");
  const base = env("STRIPE_API_BASE");
  if (base && key.startsWith("sk_live_")) throw new Error("STRIPE_API_BASE can't be used with a live key");
  const url = base ? new URL(base) : undefined;
  client = new Stripe(key, {
    maxNetworkRetries: 2,
    timeout: 20_000,
    appInfo: { name: "PureFlow Filtration" },
    ...(url && {
      host: url.hostname,
      port: url.port || (url.protocol === "http:" ? 80 : 443),
      protocol: url.protocol === "http:" ? "http" : "https",
    }),
  });
  return client;
}

/** The id of an expandable Stripe field. */
export const stripeId = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);
