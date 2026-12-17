import { timingSafeEqual } from "node:crypto";
import { runBilling } from "@/lib/billing/run";
import { jsonError } from "@/lib/http";
import { stripeConfigured } from "@/lib/stripe";
import { isoDay } from "@/lib/subscriptions/schedule";

// Charges subscription shipments and Industrial service months that are due.
// Called once a day by a scheduler with "Authorization: Bearer <CRON_SECRET>".
// Vercel Cron sends GET with that header; other schedulers can POST.

export const maxDuration = 300;

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return false;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function handle(req: Request) {
  if (!authorized(req)) return jsonError(401, "Unauthorized");
  if (!stripeConfigured()) return jsonError(503, "Payments aren't configured");
  try {
    const summary = await runBilling(isoDay(Date.now()));
    console.info("[billing] run finished", summary);
    return Response.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[billing] run failed", err);
    return jsonError(500, "Billing run failed");
  }
}

export const GET = handle;
export const POST = handle;
