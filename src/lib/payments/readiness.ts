import "server-only";
import { createHash } from "node:crypto";
import Stripe from "stripe";
import { db } from "@/lib/db";
import { deploymentStage } from "@/lib/deployment";
import { stripe } from "@/lib/stripe";

// Payments are switched on only when:
//   1. both Stripe secrets are set and well formed, and a live key is set
//      only on production (PUREFLOW_ENV=production, see deployment.ts),
//   2. Stripe accepts the secret key, in the mode its prefix says,
//   3. Stripe has delivered a signed test event to the webhook with the
//      current signing secret (an admin sends it; see webhook-check.ts), and
//   4. sandbox keys aren't pointed at a database that holds live payments.
// Until then checkout, saving a card and the billing run stay off, so no one
// can start a payment that the webhook couldn't confirm. Secret values are
// never logged, stored or returned.

/** Secret keys from the Stripe dashboard: sk_test_ (test mode and sandboxes) or sk_live_. */
const SECRET_KEY = /^sk_(test|live)_[A-Za-z0-9_]{16,}$/;
/** The signing secret of the webhook endpoint. */
const WEBHOOK_SECRET = /^whsec_[A-Za-z0-9+/=_-]{16,}$/;

export type NotReadyReason =
  | "secret_key_missing"
  | "secret_key_malformed"
  | "webhook_secret_missing"
  | "webhook_secret_malformed"
  /** STRIPE_API_BASE (stripe-mock) is set alongside a live key. */
  | "test_server_with_live_key"
  /** A live key on a server that isn't production, such as Cloudflare staging. */
  | "live_key_outside_production"
  /** Stripe answered that the key is invalid, revoked or lacks permission. */
  | "secret_key_rejected"
  /** The key's prefix and the mode Stripe reports for it differ. */
  | "mode_mismatch"
  /** Stripe couldn't be reached to check the key. */
  | "stripe_unreachable"
  /** No signed test event has arrived with the current signing secret in this mode. */
  | "webhook_unverified"
  /** Sandbox (test) keys on a database that already holds live payments. */
  | "sandbox_keys_on_live_data";

export type PaymentReadiness = { ready: true; livemode: boolean } | { ready: false; reason: NotReadyReason };

const notReady = (reason: NotReadyReason): PaymentReadiness => ({ ready: false, reason });

/**
 * Whether the site is set to Stripe's live mode. New orders, subscriptions,
 * service contracts and saved cards are tagged with this.
 */
export const paymentLivemode = () => (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_live_");

/** Checks that both secrets are present and well formed. No network call. */
export function paymentConfig(): PaymentReadiness {
  const key = process.env.STRIPE_SECRET_KEY ?? "";
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  if (!key) return notReady("secret_key_missing");
  if (!SECRET_KEY.test(key)) return notReady("secret_key_malformed");
  if (!secret) return notReady("webhook_secret_missing");
  if (!WEBHOOK_SECRET.test(secret)) return notReady("webhook_secret_malformed");
  const livemode = key.startsWith("sk_live_");
  if (livemode && process.env.STRIPE_API_BASE) return notReady("test_server_with_live_key");
  if (livemode && deploymentStage() !== "production") return notReady("live_key_outside_production");
  return { ready: true, livemode };
}

/** How long a check is trusted before Stripe is asked again. */
const TRUST_MS = { ready: 10 * 60_000, refused: 60_000, unreachable: 15_000 } as const;

let cache: { fingerprint: string; until: number; result: Promise<PaymentReadiness> } | undefined;

/**
 * Everything payments need: the secrets, the key, the webhook and the data.
 * Checkout, card saving and the billing run call this.
 */
export async function paymentReadiness(): Promise<PaymentReadiness> {
  const key = await checkStripeKey();
  if (!key.ready) return key;
  try {
    if (!key.livemode && (await holdsLivePayments())) return notReady("sandbox_keys_on_live_data");
    if (!(await webhookVerified(key.livemode))) return notReady("webhook_unverified");
  } catch (err) {
    console.error(`[payments] couldn't check the payment records (${errorName(err)}); payments are paused`);
    return notReady("stripe_unreachable");
  }
  return key;
}

/**
 * Both secrets well formed, and Stripe accepts the secret key in the mode its
 * prefix says. The answer is kept for a few minutes per server instance;
 * concurrent callers share one request to Stripe.
 */
export async function checkStripeKey(): Promise<PaymentReadiness> {
  const config = paymentConfig();
  if (!config.ready) return config;
  const fingerprint = createHash("sha256")
    .update(
      [process.env.STRIPE_SECRET_KEY, process.env.STRIPE_WEBHOOK_SECRET, process.env.STRIPE_API_BASE ?? ""].join("\n"),
    )
    .digest("hex");
  const now = Date.now();
  if (cache && cache.fingerprint === fingerprint && cache.until > now) return cache.result;

  const entry = { fingerprint, until: now + TRUST_MS.unreachable, result: verifyKey(config.livemode) };
  cache = entry;
  const result = await entry.result;
  entry.until =
    Date.now() +
    (result.ready ? TRUST_MS.ready : result.reason === "stripe_unreachable" ? TRUST_MS.unreachable : TRUST_MS.refused);
  return result;
}

/** Forgets the last checks. For tests. */
export function resetPaymentReadiness() {
  cache = undefined;
  verifiedSecrets.clear();
  liveData = undefined;
}

const errorName = (err: unknown) =>
  err instanceof Stripe.errors.StripeError ? err.type : err instanceof Error ? err.name : "unknown";

/** The signing secret's hash, the form WebhookCheck stores. */
export function webhookSecretHash(secret = process.env.STRIPE_WEBHOOK_SECRET ?? "") {
  return createHash("sha256").update(`pureflow:webhook-check:${secret}`).digest("hex");
}

// A verified secret stays verified, so a positive answer is kept per instance.
const verifiedSecrets = new Set<string>();

/** Whether a signed test event has arrived with the current signing secret in this mode. */
export async function webhookVerified(livemode: boolean) {
  const hash = webhookSecretHash();
  const key = `${livemode}:${hash}`;
  if (verifiedSecrets.has(key)) return true;
  const check = await db().webhookCheck.findFirst({
    where: { secretHash: hash, livemode, verifiedAt: { not: null } },
    select: { id: true },
  });
  if (check) verifiedSecrets.add(key);
  return !!check;
}

let liveData: { until: number; value: boolean } | undefined;

/** Whether this database already holds live-mode payments or customers. Once true, it stays true. */
export async function holdsLivePayments() {
  if (liveData && (liveData.value || liveData.until > Date.now())) return liveData.value;
  const found =
    (await db().order.findFirst({ where: { livemode: true }, select: { id: true } })) ??
    (await db().user.findFirst({
      where: { stripeLivemode: true, stripeCustomerId: { not: null } },
      select: { id: true },
    }));
  liveData = { until: Date.now() + 60_000, value: !!found };
  return liveData.value;
}

export type SandboxBillingBlock =
  /** The production deployment: its database is the real one. */
  | "sandbox_billing_on_production"
  /** PUREFLOW_ENV doesn't say this is staging or development. */
  | "sandbox_billing_stage_unset"
  /** ALLOW_SANDBOX_BILLING isn't "true" on this server. */
  | "sandbox_billing_not_allowed"
  /** The database already holds live payments or customers. */
  | "sandbox_billing_live_data";

/**
 * Sandbox (test-mode) charges run only against a database meant for testing:
 * never on production, only where PUREFLOW_ENV says staging or development
 * on any host, only where ALLOW_SANDBOX_BILLING=true is set, and never once
 * the database holds live payments. Returns why not, or null when they may run.
 */
export async function sandboxBillingBlock(): Promise<SandboxBillingBlock | null> {
  const stage = deploymentStage();
  if (stage === "production") return "sandbox_billing_on_production";
  if (stage === null) return "sandbox_billing_stage_unset";
  if (process.env.ALLOW_SANDBOX_BILLING !== "true") return "sandbox_billing_not_allowed";
  if (await holdsLivePayments()) return "sandbox_billing_live_data";
  return null;
}

async function verifyKey(livemode: boolean): Promise<PaymentReadiness> {
  try {
    // Any secret key can read the balance, and the answer says which mode the key is in.
    const balance = await stripe().balance.retrieve({}, { maxNetworkRetries: 0, timeout: 8_000 });
    if (balance.livemode !== livemode) {
      console.error("[payments] Stripe reports a different mode for the secret key; payments stay off");
      return notReady("mode_mismatch");
    }
    return { ready: true, livemode };
  } catch (err) {
    // Only the error's type is logged: Stripe's messages can quote part of the key.
    if (err instanceof Stripe.errors.StripeAuthenticationError || err instanceof Stripe.errors.StripePermissionError) {
      console.error(`[payments] Stripe refused the secret key (${err.type}); payments stay off until it's replaced`);
      return notReady("secret_key_rejected");
    }
    console.error(`[payments] couldn't reach Stripe to check the secret key (${errorName(err)}); payments are paused`);
    return notReady("stripe_unreachable");
  }
}

/** What a customer is told when payments aren't ready. */
export function notReadyMessage(reason: NotReadyReason) {
  return reason === "stripe_unreachable"
    ? "We can't reach our payment provider right now. Try again in a few minutes."
    : "Online payment isn't switched on yet.";
}

/** What each reason means, for the admin payments page. */
export const REASON_TEXT: Record<NotReadyReason | SandboxBillingBlock, string> = {
  secret_key_missing: "STRIPE_SECRET_KEY isn't set.",
  secret_key_malformed: "STRIPE_SECRET_KEY isn't a secret key. It starts with sk_test_ or sk_live_.",
  webhook_secret_missing: "STRIPE_WEBHOOK_SECRET isn't set.",
  webhook_secret_malformed: "STRIPE_WEBHOOK_SECRET isn't a signing secret. It starts with whsec_.",
  test_server_with_live_key: "STRIPE_API_BASE is set alongside a live key. Remove STRIPE_API_BASE.",
  live_key_outside_production:
    "A live key is set, but live keys work only where PUREFLOW_ENV=production. Use a sandbox key here.",
  secret_key_rejected: "Stripe refused the secret key. Replace it with a current one.",
  mode_mismatch: "Stripe reports a different mode for this key than its prefix says.",
  stripe_unreachable: "Stripe couldn't be reached. Try again in a few minutes.",
  webhook_unverified: "No test event has arrived with this signing secret yet. Send one below.",
  sandbox_keys_on_live_data: "Sandbox keys are set, but this database already holds live payments.",
  sandbox_billing_on_production: "Sandbox charges don't run on the production deployment.",
  sandbox_billing_stage_unset: "Sandbox charges run only where PUREFLOW_ENV is staging or development.",
  sandbox_billing_not_allowed: "Sandbox charges run only where ALLOW_SANDBOX_BILLING=true is set.",
  sandbox_billing_live_data: "Sandbox charges don't run on a database that holds live payments.",
};
