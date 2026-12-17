import "server-only";
import Stripe from "stripe";
import { deploymentStage } from "./deployment";
import { env } from "./env";

let client: { stripe: Stripe; settings: string } | undefined;

/**
 * The Stripe client, created on first use so builds don't need the key.
 * Check paymentReadiness() (src/lib/payments/readiness.ts) before moving money.
 * STRIPE_API_BASE points it at stripe-mock for local tests and CI; it's
 * refused with a live key so a misconfigured server can't send live charges
 * anywhere but Stripe. A live key is refused outright outside production
 * (staging included), whatever calls this.
 */
export function stripe(): Stripe {
  const key = env("STRIPE_SECRET_KEY");
  const base = env("STRIPE_API_BASE");
  // Settings don't change on a running server; tests change them between cases.
  const settings = `${key}\n${base ?? ""}`;
  if (client?.settings === settings) return client.stripe;
  if (key.startsWith("sk_live_")) {
    if (base) throw new Error("STRIPE_API_BASE can't be used with a live key");
    if (deploymentStage() !== "production") throw new Error("Live Stripe keys are refused outside production");
  }
  const url = base ? new URL(base) : undefined;
  const created = new Stripe(key, {
    maxNetworkRetries: 2,
    timeout: 20_000,
    appInfo: { name: "PureFlow Filtration" },
    ...(url && {
      host: url.hostname,
      port: url.port || (url.protocol === "http:" ? 80 : 443),
      protocol: url.protocol === "http:" ? "http" : "https",
    }),
  });
  client = { stripe: created, settings };
  return created;
}

/** The id of an expandable Stripe field. */
export const stripeId = (v: string | { id: string } | null | undefined) =>
  typeof v === "string" ? v : (v?.id ?? null);
