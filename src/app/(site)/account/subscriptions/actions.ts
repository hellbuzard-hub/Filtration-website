"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { inServiceArea } from "@/lib/service-area";
import { applyAction, defaultShipOn, INTERVAL_OPTIONS, isoDay, MAX_QUANTITY, type SubscribedFilter } from "@/lib/subscriptions/schedule";
import { PLAN_IDS, planAllowed } from "@/lib/subscriptions/plans";
import { PLAN_TO_DB, subscriptionSelect, toDbDate, toHubFilter } from "@/lib/data/subscriptions";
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
    intervalDays: z.number().int().refine((d) => (INTERVAL_OPTIONS as readonly number[]).includes(d)),
  }),
  z.object({ type: z.literal("setQuantity"), id: idSchema, quantity: z.number().int().min(1).max(MAX_QUANTITY) }),
  z.object({ type: z.literal("setPlan"), id: idSchema, plan: z.enum(PLAN_IDS) }),
]);

export type HubActionResult = { ok: true; filter: SubscribedFilter } | { ok: false; error: string };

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
    select: { ...subscriptionSelect, location: { select: { postalCode: true } } },
  });
  if (!row) return { ok: false, error: "We couldn't find that filter on your account." };

  const handService = inServiceArea(row.location.postalCode);
  if (action.type === "setPlan" && !planAllowed(action.plan, handService)) {
    return { ok: false, error: "Hand delivery and replacement aren't offered at this address yet." };
  }

  const before = toHubFilter(row);
  const today = isoDay(Date.now());
  const after = applyAction(before, action, today, { handService });
  if (after === before) return { ok: true, filter: before };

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
  fieldErrors?: Partial<Record<"locationId" | "variantId" | "label" | "quantity" | "intervalDays" | "installedOn" | "plan", string[]>>;
};

const MAX_PER_LOCATION = 200;

export async function createSubscription(_prev: NewSubscriptionState, formData: FormData): Promise<NewSubscriptionState> {
  const session = await auth();
  if (!session?.user) return { error: "Your session ended. Sign in again to add a filter." };
  if (!rateLimit(`hub:${session.user.id}`, LIMITS.accountWrite).ok) {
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
    select: { id: true, postalCode: true, _count: { select: { subscriptions: true } } },
  });
  if (!location) return { fieldErrors: { locationId: ["Choose one of your locations"] } };
  if (location._count.subscriptions >= MAX_PER_LOCATION) {
    return { error: `A location can have up to ${MAX_PER_LOCATION} filters. Contact us to add more.` };
  }
  if (!planAllowed(input.plan, inServiceArea(location.postalCode))) {
    return { fieldErrors: { plan: ["Hand delivery and replacement aren't offered at this address yet"] } };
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
      plan: PLAN_TO_DB[input.plan],
      intervalDays: input.intervalDays,
      installedOn: toDbDate(input.installedOn),
      nextShipOn: toDbDate(defaultShipOn(input, today)),
    },
  });
  redirect(`/account/subscriptions?location=${location.id}`);
}
