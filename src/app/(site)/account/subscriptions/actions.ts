"use server";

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
  localDay,
  MAX_QUANTITY,
  setIndustrialService,
  type Location,
  type SubscribedFilter,
} from "@/lib/subscriptions/schedule";
import { industrialServiceAvailable, PLAN_IDS, planAllowed } from "@/lib/subscriptions/plans";
import { industrialFits } from "@/lib/subscriptions/visits";
import { loadHub, PLAN_TO_DB, subscriptionSelect, toDbDate, toHubFilter } from "@/lib/data/subscriptions";
import { idSchema, newSubscriptionSchema } from "@/lib/validation";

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

const SITE_TOO_LARGE = "This site is larger than our standard plans. Contact us for a quote.";

export async function updateSubscription(input: unknown): Promise<HubActionResult> {
  const session = await auth();
  if (!session?.user) return { ok: false, error: "Your session ended. Sign in again to make changes." };

  if (!rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite).ok) {
    return { ok: false, error: "Too many changes at once. Wait a minute and try again." };
  }

  const parsed = actionSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That change isn't valid." };
  const action = parsed.data;

  // Ownership check in the query itself: another customer's id finds nothing.
  const row = await db().subscription.findFirst({
    where: { id: action.id, location: { userId: session.user.id }, status: { in: ["ACTIVE", "PAUSED"] } },
    select: { ...subscriptionSelect, location: { select: { id: true, postalCode: true, industrialService: true } } },
  });
  if (!row) return { ok: false, error: "We couldn't find that filter on your account." };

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
  const today = localDay(Date.now());
  const after = applyAction(before, action, today, ctx);
  if (after === before) return { ok: true, filter: before };
  if (action.type === "setQuantity" && ctx.industrial) {
    const [site] = await loadHub(session.user.id, row.location.id);
    if (!site || !industrialFits(site.filters.map((f) => (f.id === after.id ? after : f)))) {
      return { ok: false, error: SITE_TOO_LARGE };
    }
  }

  const saved = await db().subscription.update({
    where: { id: row.id },
    data: {
      quantity: after.quantity,
      plan: PLAN_TO_DB[after.plan],
      intervalDays: after.intervalDays,
      nextShipOn: after.nextShipOn ? toDbDate(after.nextShipOn) : null,
      status: after.paused ? "PAUSED" : "ACTIVE",
    },
    select: subscriptionSelect,
  });
  return { ok: true, filter: toHubFilter(saved) };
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
  if (!rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite).ok) {
    return { error: "Too many changes at once. Wait a minute and try again." };
  }

  const today = localDay(Date.now());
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
  const [location] = await loadHub(session.user.id, input.locationId);
  if (!location) return { fieldErrors: { locationId: ["Choose one of your locations"] } };
  if (location.filters.length >= MAX_PER_LOCATION) {
    return { error: `A location can have up to ${MAX_PER_LOCATION} filters. Contact us to add more.` };
  }
  // Industrial service sites put every filter on the industrial plan, whatever was sent.
  const plan = location.industrialService ? "industrial" : input.plan;
  if (!planAllowed(plan, { handService: location.handService, industrial: location.industrialService })) {
    return { fieldErrors: { plan: ["That plan isn't offered at this address"] } };
  }
  const variant = await db().variant.findFirst({
    where: { id: input.variantId, active: true, product: { active: true } },
    select: { id: true, priceCents: true, merv: true },
  });
  if (!variant) return { fieldErrors: { variantId: ["Choose a filter from the list"] } };
  const added = { quantity: input.quantity, unitPriceCents: variant.priceCents, merv: variant.merv };
  if (location.industrialService && !industrialFits([...location.filters, added])) return { error: SITE_TOO_LARGE };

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
  if (!rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite).ok) {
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
  if (on && !industrialFits(loc.filters)) return { ok: false, error: SITE_TOO_LARGE };
  const next = setIndustrialService(loc, on);
  if (next === loc) return { ok: true, location: loc };

  await db().$transaction([
    db().location.update({ where: { id: loc.id }, data: { industrialService: on } }),
    db().subscription.updateMany({
      where: { locationId: loc.id, status: { in: ["ACTIVE", "PAUSED"] } },
      data: { plan: on ? "INDUSTRIAL" : "VALUE" },
    }),
  ]);
  const [saved] = await loadHub(session.user.id, loc.id);
  return { ok: true, location: saved };
}
