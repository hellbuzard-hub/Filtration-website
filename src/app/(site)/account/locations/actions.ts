"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth-guards";
import { LIMITS, rateLimit } from "@/lib/rate-limit";
import { addFilterUrl, readChoice } from "@/lib/subscriptions/add-filter";
import { locationSchema } from "@/lib/validation";

export type LocationFormState = {
  error?: string;
  fieldErrors?: Partial<Record<keyof z.input<typeof locationSchema>, string[]>>;
  values?: Record<string, string>;
};

const FIELDS = ["name", "kind", "line1", "line2", "city", "region", "postalCode", "poNumber"] as const;
const MAX_LOCATIONS = 50;

export async function createLocation(_prev: LocationFormState, formData: FormData): Promise<LocationFormState> {
  const session = await requireUser("/account/locations/new");
  const values = Object.fromEntries(FIELDS.map((k) => [k, String(formData.get(k) ?? "").slice(0, 200)])) as Record<
    (typeof FIELDS)[number],
    string
  >;

  if (!rateLimit(`account:${session.user.id}`, LIMITS.accountWrite).ok) {
    return { error: "Too many changes at once. Wait a minute and try again.", values };
  }
  const parsed = locationSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors, values };

  const data = parsed.data;
  if ((await db().location.count({ where: { userId: session.user.id } })) >= MAX_LOCATIONS) {
    return { error: `An account can have up to ${MAX_LOCATIONS} locations. Contact us to add more.`, values };
  }
  const created = await db().location.create({
    data: {
      ...data,
      // Purchase orders only apply to business locations.
      poNumber: data.kind === "BUSINESS" ? (data.poNumber ?? null) : null,
      line2: data.line2 ?? null,
      userId: session.user.id,
    },
  });
  const form = Object.fromEntries(formData);
  redirect(
    form.next === "filter"
      ? addFilterUrl({ ...readChoice(form), location: created.id })
      : `/account/subscriptions?location=${created.id}`,
  );
}
