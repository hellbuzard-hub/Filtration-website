import type { Metadata } from "next";
import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth-guards";
import { billingReadiness } from "@/lib/billing/run";
import {
  checkStripeKey,
  paymentConfig,
  paymentLivemode,
  paymentReadiness,
  REASON_TEXT,
  type NotReadyReason,
} from "@/lib/payments/readiness";
import { webhookCheckStatus } from "@/lib/payments/webhook-check";
import { sendTestEvent } from "./actions";

export const metadata: Metadata = { title: "Payments", robots: { index: false } };

const timeFmt = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/New_York",
});

export default function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1 className="text-3xl font-bold font-plate">Payments</h1>
      <Suspense fallback={<div className="mt-8 h-64 animate-pulse rounded-panel bg-media-deep" />}>
        <Status searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const SENT: Record<string, string> = {
  "1": "Test event requested. Stripe usually delivers it within a few seconds; reload to check.",
  busy: "Too many tries at once. Wait a minute and try again.",
  stripe_error: "Stripe didn't accept the test session. Check the server log, then try again.",
};

async function Status({ searchParams }: Pick<PageProps<"/admin/payments">, "searchParams">) {
  const [, { sent }] = await Promise.all([requireAdmin(), searchParams]);
  const config = paymentConfig();
  const [key, payments, billing] = await Promise.all([checkStripeKey(), paymentReadiness(), billingReadiness()]);
  const livemode = paymentLivemode();
  const check = key.ready ? await webhookCheckStatus(livemode) : null;
  const sentText = typeof sent === "string" ? (SENT[sent] ?? REASON_TEXT[sent as NotReadyReason]) : undefined;

  const rows: [string, string, boolean][] = [
    ["Mode", config.ready || key.ready ? (livemode ? "Live" : "Test (sandbox)") : "Not set", true],
    ["Secret key", key.ready ? "Accepted by Stripe" : REASON_TEXT[key.reason], key.ready],
    [
      "Webhook",
      check?.verifiedAt
        ? `Verified ${timeFmt.format(check.verifiedAt)}`
        : check?.pendingSince
          ? `Waiting for Stripe's test event, requested ${timeFmt.format(check.pendingSince)}`
          : "Not verified",
      !!check?.verifiedAt,
    ],
    ["Checkout and saving cards", payments.ready ? "On" : `Off. ${REASON_TEXT[payments.reason]}`, payments.ready],
    ["Billing run", billing.ok ? "On" : `Off. ${REASON_TEXT[billing.reason as NotReadyReason]}`, billing.ok],
  ];

  return (
    <>
      <dl className="mt-8 divide-y divide-line rounded-panel border border-line bg-white" data-testid="payment-status">
        {rows.map(([label, value, good]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-6 gap-y-1 p-4">
            <dt className="font-semibold">{label}</dt>
            <dd className={good ? "text-clearwater-600" : "text-housing-700"} data-testid={`status-${label}`}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <section className="mt-8 rounded-panel border border-line bg-white p-5" aria-labelledby="test-event">
        <h2 id="test-event" className="font-semibold">
          Webhook test event
        </h2>
        <p className="mt-1 text-sm text-housing-500">
          Payments open only after Stripe delivers a signed test event to this site. The test creates a Checkout session
          that asks for no payment and expires it at once; Stripe then sends checkout.session.expired to the webhook.
          Nothing is charged. Run it again after changing the signing secret.
        </p>
        {sentText && (
          <p role="status" className="mt-3 text-sm" data-testid="test-event-result">
            {sentText}
          </p>
        )}
        <form action={sendTestEvent} className="mt-4">
          <button type="submit" disabled={!key.ready} className="btn text-sm btn-primary">
            Send a test event
          </button>
        </form>
      </section>
    </>
  );
}
