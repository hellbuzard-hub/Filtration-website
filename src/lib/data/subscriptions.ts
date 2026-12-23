import "server-only";
import { db } from "@/lib/db";
import { inServiceArea } from "@/lib/service-area";
import { isoDay, type Location, type SubscribedFilter } from "@/lib/subscriptions/schedule";
import type { PlanId } from "@/lib/subscriptions/plans";
import type { Plan, Prisma } from "@/generated/prisma/client";

export const PLAN_TO_DB: Record<PlanId, Plan> = {
  value: "VALUE",
  good: "GOOD",
  best: "BEST",
  industrial: "INDUSTRIAL",
};
const PLAN_FROM_DB: Record<Plan, PlanId> = { VALUE: "value", GOOD: "good", BEST: "best", INDUSTRIAL: "industrial" };

const dateOnly = (d: Date) => isoDay(d.getTime());
export const toDbDate = (iso: string) => new Date(`${iso}T00:00:00Z`);

export const subscriptionSelect = {
  id: true,
  label: true,
  quantity: true,
  plan: true,
  intervalDays: true,
  installedOn: true,
  nextShipOn: true,
  status: true,
  variant: {
    select: {
      sku: true,
      name: true,
      priceCents: true,
      merv: true,
      depthIn: true,
      product: { select: { name: true, ratedDays: true } },
    },
  },
} satisfies Prisma.SubscriptionSelect;

type SubscriptionRow = Prisma.SubscriptionGetPayload<{ select: typeof subscriptionSelect }>;

/** Database row to the hub's filter shape. Prices come from the catalog. */
export function toHubFilter(s: SubscriptionRow): SubscribedFilter {
  return {
    id: s.id,
    label: s.label,
    product: `${s.variant.product.name}, ${s.variant.name}`,
    sku: s.variant.sku,
    quantity: s.quantity,
    unitPriceCents: s.variant.priceCents,
    merv: s.variant.merv,
    depthIn: s.variant.depthIn,
    ratedDays: s.variant.product.ratedDays,
    intervalDays: s.intervalDays,
    installedOn: dateOnly(s.installedOn),
    nextShipOn: s.nextShipOn ? dateOnly(s.nextShipOn) : null,
    paused: s.status === "PAUSED",
    plan: PLAN_FROM_DB[s.plan],
  };
}

export const formatAddress = (l: {
  line1: string;
  line2: string | null;
  city: string;
  region: string;
  postalCode: string;
}) => `${l.line1}${l.line2 ? `, ${l.line2}` : ""}, ${l.city}, ${l.region} ${l.postalCode}`;

/** A customer's locations and active or paused subscriptions, for the hub. */
export async function loadHub(userId: string, locationId?: string): Promise<Location[]> {
  const locations = await db().location.findMany({
    where: { userId, ...(locationId ? { id: locationId } : {}) },
    orderBy: { createdAt: "asc" },
    include: {
      subscriptions: {
        where: { status: { in: ["ACTIVE", "PAUSED"] } },
        orderBy: { createdAt: "asc" },
        select: subscriptionSelect,
      },
    },
  });
  return locations.map((l) => ({
    id: l.id,
    name: l.name,
    address: formatAddress(l),
    kind: l.kind === "HOME" ? "home" : "business",
    poNumber: l.poNumber ?? undefined,
    handService: inServiceArea(l.postalCode),
    industrialService: l.industrialService,
    filters: l.subscriptions.map(toHubFilter),
  }));
}
