"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { inServiceArea, SERVICE_AREA_TEXT } from "@/lib/service-area";
import {
  applyAction,
  defaultShipOn,
  INTERVAL_OPTIONS,
  isoDay,
  MAX_QUANTITY,
  setIndustrialService,
  type Location,
  type SubscribedFilter,
} from "@/lib/subscriptions/schedule";
import { industrialServiceAvailable, INDUSTRIAL_SERVICE, PLAN_IDS, planAllowed } from "@/lib/subscriptions/plans";
import { loadHub, PLAN_TO_DB, subscriptionSelect, toDbDate, toHubFilter } from "@/lib/data/subscriptions";
import { idSchema, newSubscriptionSchema } from "@/lib/validation";
import { billServiceNow } from "@/lib/billing/run";
import { paymentLivemode } from "@/lib/payments/readiness";
import { logError } from "@/lib/log";
import { cancelFilter } from "@/lib/subscriptions/cancel";

// Every hub button posts here. The input is untrusted: validate its shape,
// check the subscription belongs to the signed-in customer, then apply the same
// pure rules the preview uses, with the service area decided on the server.
const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("skip"), id: idSchema }),
  z.object({ type: z.literal("shipNow"), id: idSchema }),
  z.object({ type: z.literal("pause"), id: idSchema }),
  z.object({ type: z.literal("resume"), id: idSchema }),
  z.object({
    type: z.literal("setInterval"),
    id: idSchema,
    intervalDays: z
      .number()
      .int()
      .refine((d) => (INTERVAL_OPTIONS as readonly number[]).includes(d)),
  }),
  z.object({ type: z.literal("setQuantity"), id: idSchema, quantity: z.number().int().min(1).max(MAX_QUANTITY) }),
  z.object({ type: z.literal("setPlan"), id: idSchema, plan: z.enum(PLAN_IDS) }),
]);

export type HubActionResult = { ok: true; filter: SubscribedFilter } | { ok: false; error: string };

export async function updateSubscription(input: unknown): Promise<HubActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Your session ended. Sign in again to make changes." };

  if (!(await rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite)).ok) {
    return { ok: false, error: "Too many changes at once. Wait a minute and try again." };
  }

  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const action = parsed.data;

  // Ownership check in the query itself: another customer's id finds nothing.
  const row = await db().subscription.findFirst({
    where: { id: action.id, location: { userId: session.user.id } },
    select: { ...subscriptionSelect, location: { select: { postalCode: true, industrialService: true } } },
  });
  if (!row) return { ok: false, error: "We couldn't find that filter on your account." };
  if (row.status === "CANCELLED") return { ok: false, error: CANCELLED_ELSEWHERE };

  const ctx = { handService: inServiceArea(row.location.postalCode), industrial: row.location.industrialService };
  if (action.type === "setPlan" && !planAllowed(action.plan, ctx)) {
    return {
      ok: false,
      error: ctx.industrial
        ? "Filters at this site are covered by Industrial service. End the service to choose plans per filter."
        : "That plan isn't offered at this address.",
    };
  }

  const before = toHubFilter(row);
  const today = isoDay(Date.now());
  const after = applyAction(before, action, today, ctx);
  if (after === before) return { ok: true, filter: before };

  // Only while it's still active or paused: an edit from a page opened before
  // the filter was cancelled can't bring it back.
  const saved = await db().$transaction(async (tx) => {
    const changed = await tx.subscription.updateMany({
      where: { id: row.id, status: { in: ["ACTIVE", "PAUSED"] } },
      data: {
        quantity: after.quantity,
        plan: PLAN_TO_DB[after.plan],
        intervalDays: after.intervalDays,
        nextShipOn: after.nextShipOn ? toDbDate(after.nextShipOn) : null,
        status: after.paused ? "PAUSED" : "ACTIVE",
      },
    });
    return changed.count ? tx.subscription.findUnique({ where: { id: row.id }, select: subscriptionSelect }) : null;
  });
  if (!saved) return { ok: false, error: CANCELLED_ELSEWHERE };
  return { ok: true, filter: toHubFilter(saved) };
}

const CANCELLED_ELSEWHERE = "This filter was cancelled. Reload the page to see your filters.";

// ─────────── Cancel a filter ───────────

export type CancelActionResult = { ok: true; id: string } | { ok: false; error: string };

const cancelSchema = z.object({ id: idSchema, label: z.string().min(1).max(200) });

/**
 * Cancels one filter for good. The page sends the filter's id and the label
 * the customer confirmed; both have to match one of the customer's own
 * filters. See cancelFilter for what happens to its shipments.
 */
export async function cancelSubscription(input: unknown): Promise<CancelActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Your session ended. Sign in again to make changes." };
  if (!(await rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite)).ok) {
    return { ok: false, error: "Too many changes at once. Wait a minute and try again." };
  }
  const parsed = cancelSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const { id, label } = parsed.data;

  const outcome = await cancelFilter(session.user.id, id, label);
  if (!outcome.ok) {
    return {
      ok: false,
      error:
        outcome.reason === "already_cancelled"
          ? CANCELLED_ELSEWHERE
          : outcome.reason === "not_this_filter"
            ? "This filter changed since the page loaded. Reload the page and try again."
            : "We couldn't find that filter on your account.",
    };
  }
  // Shows the billing notice without any shipment this cancelled.
  refresh();
  return { ok: true, id };
}

// ─────────── Add a filter ───────────

export type NewSubscriptionState = {
  error?: string;
  fieldErrors?: Partial<
    Record<"locationId" | "variantId" | "label" | "quantity" | "intervalDays" | "installedOn" | "plan", string[]>
  >;
};

const MAX_PER_LOCATION = 200;

export async function createSubscription(
  _prev: NewSubscriptionState,
  formData: FormData,
): Promise<NewSubscriptionState> {
  const session = await auth();
  if (!session?.user) return { error: "Your session ended. Sign in again to add a filter." };
  if (!(await rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite)).ok) {
    return { error: "Too many changes at once. Wait a minute and try again." };
  }

  const today = isoDay(Date.now());
  const raw = Object.fromEntries(
    ["locationId", "variantId", "label", "quantity", "intervalDays", "installedOn", "plan"].map((k) => [
      k,
      String(formData.get(k) ?? "").slice(0, 200),
    ]),
  );
  const parsed = newSubscriptionSchema(today).safeParse(raw);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const input = parsed.data;

  if (!(INTERVAL_OPTIONS as readonly number[]).includes(input.intervalDays)) {
    return { fieldErrors: { intervalDays: ["Choose a schedule from the list"] } };
  }
  const location = await db().location.findFirst({
    where: { id: input.locationId, userId: session.user.id },
    select: {
      id: true,
      postalCode: true,
      industrialService: true,
      _count: { select: { subscriptions: { where: { status: { in: ["ACTIVE", "PAUSED"] } } } } },
    },
  });
  if (!location) return { fieldErrors: { locationId: ["Choose one of your locations"] } };
  if (location._count.subscriptions >= MAX_PER_LOCATION) {
    return { error: `A location can have up to ${MAX_PER_LOCATION} filters. Contact us to add more.` };
  }
  // Industrial service sites put every filter on the industrial plan, whatever was sent.
  const plan = location.industrialService ? "industrial" : input.plan;
  if (!planAllowed(plan, { handService: inServiceArea(location.postalCode), industrial: location.industrialService })) {
    return { fieldErrors: { plan: ["That plan isn't offered at this address"] } };
  }
  const variant = await db().variant.findFirst({
    where: { id: input.variantId, active: true, product: { active: true } },
    select: { id: true },
  });
  if (!variant) return { fieldErrors: { variantId: ["Choose a filter from the list"] } };

  await db().subscription.create({
    data: {
      locationId: location.id,
      variantId: variant.id,
      label: input.label,
      quantity: input.quantity,
      plan: PLAN_TO_DB[plan],
      intervalDays: input.intervalDays,
      installedOn: toDbDate(input.installedOn),
      nextShipOn: toDbDate(defaultShipOn(input, today)),
      // Billed only in the Stripe mode it was started in.
      livemode: paymentLivemode(),
    },
  });
  redirect(`/account/subscriptions?location=${location.id}`);
}

// ─────────── Industrial service ───────────

export type ServiceActionResult = { ok: true; location: Location } | { ok: false; error: string };

/** Starts or ends a business location's Industrial service contract. */
export async function updateIndustrialService(input: unknown): Promise<ServiceActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Your session ended. Sign in again to make changes." };
  if (!(await rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite)).ok) {
    return { ok: false, error: "Too many changes at once. Wait a minute and try again." };
  }
  const parsed = z.object({ locationId: idSchema, on: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const { locationId, on } = parsed.data;

  const [loc] = await loadHub(session.user.id, locationId);
  if (!loc) return { ok: false, error: "We couldn't find that location on your account." };
  if (on && !industrialServiceAvailable(loc)) {
    return { ok: false, error: `Industrial service is for business locations ${SERVICE_AREA_TEXT}.` };
  }
  if (on && loc.filters.reduce((n, f) => n + f.quantity, 0) > INDUSTRIAL_SERVICE.maxFilters) {
    return { ok: false, error: "This site is larger than our standard contract. Contact us for a quote." };
  }
  const next = setIndustrialService(loc, on);
  if (next === loc) return { ok: true, location: loc };
  // The service is billed monthly to the card on file, so one has to be there
  // first, saved in the Stripe mode the site is in.
  const livemode = paymentLivemode();
  if (on) {
    const user = await db().user.findUnique({
      where: { id: session.user.id },
      select: { paymentMethodId: true, stripeLivemode: true },
    });
    if (!user?.paymentMethodId || user.stripeLivemode !== livemode) {
      return {
        ok: false,
        error: "Add a card in your account first. Industrial service is billed monthly to the card on file.",
      };
    }
  }

  const today = isoDay(Date.now());
  await db().$transaction([
    db().location.update({
      where: { id: loc.id },
      // Each start begins a new contract; months are counted from that day.
      data: {
        industrialService: on,
        serviceStartedOn: on ? toDbDate(today) : null,
        servicePaidMonths: 0,
        serviceLivemode: livemode,
      },
    }),
    db().subscription.updateMany({
      where: { locationId: loc.id, status: { in: ["ACTIVE", "PAUSED"] } },
      data: { plan: on ? "INDUSTRIAL" : "VALUE" },
    }),
    // Ending the service drops any month not yet paid.
    ...(on
      ? []
      : [
          db().order.updateMany({
            where: {
              locationId: loc.id,
              kind: "SERVICE",
              OR: [{ status: "PAYMENT_FAILED" }, { status: "PENDING", attempts: 0 }],
            },
            data: { status: "CANCELLED" },
          }),
        ]),
  ]);
  // Charge the first month now (skipped while payments aren't ready). A
  // decline shows in the hub; the daily run retries.
  if (on) {
    await billServiceNow(loc.id, today).catch((err) => logError("[hub] first service charge failed", err));
  }
  const [saved] = await loadHub(session.user.id, loc.id);
  return { ok: true, location: saved };
}
