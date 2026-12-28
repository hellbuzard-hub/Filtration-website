"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db";
import { clientIp, LIMITS, rateLimit } from "@/lib/rate-limit";
import { inServiceArea } from "@/lib/service-area";
import { serviceRequestSchema, type ServiceRequestInput } from "@/lib/validation";

export type RequestField = keyof ServiceRequestInput;

export type RequestFormState = {
  /** Counts submissions, so the form can redraw with the values below. */
  attempt?: number;
  error?: string;
  fieldErrors?: Partial<Record<RequestField, string[]>>;
  /** Echoed back so the form keeps what the visitor typed. */
  values?: Partial<Record<Exclude<RequestField, "services">, string>> & { services?: string[] };
  success?: { email: string; outsideArea: boolean };
};

const TEXT_FIELDS = [
  "facilityType",
  "postalCode",
  "squareFeet",
  "filterCount",
  "flowRate",
  "flowUnit",
  "responseLevel",
  "message",
  "name",
  "email",
  "phone",
  "organization",
] as const;

const str = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

export async function requestServiceAction(prev: RequestFormState, formData: FormData): Promise<RequestFormState> {
  const attempt = (prev.attempt ?? 0) + 1;
  const raw = {
    ...(Object.fromEntries(TEXT_FIELDS.map((f) => [f, str(formData.get(f))])) as Record<
      (typeof TEXT_FIELDS)[number],
      string
    >),
    services: formData.getAll("services").map(str).slice(0, 50),
  };
  // Cut what we echo back, well above every field's limit, so a huge post isn't returned.
  const values = {
    ...(Object.fromEntries(TEXT_FIELDS.map((f) => [f, raw[f].slice(0, 4000)])) as Record<
      (typeof TEXT_FIELDS)[number],
      string
    >),
    services: raw.services,
  };

  // Honeypot: people never see this field. Answer as if it worked and save nothing.
  if (str(formData.get("referral_code"))) {
    return {
      attempt,
      success: { email: raw.email.trim().slice(0, 254), outsideArea: isOutside(raw.postalCode) },
    };
  }

  const parsed = serviceRequestSchema.safeParse({ ...raw, responseLevel: raw.responseLevel || undefined });
  if (!parsed.success) {
    return {
      attempt,
      error: "Please check the marked fields.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
      values,
    };
  }
  const data = parsed.data;

  const ip = clientIp(await headers());
  if (
    !rateLimit(`request:ip:${ip}`, LIMITS.serviceRequest).ok ||
    !rateLimit(`request:email:${data.email}`, LIMITS.serviceRequest).ok
  ) {
    return { attempt, error: "Too many requests. Please wait a few minutes and try again.", values };
  }

  try {
    await db().serviceRequest.create({ data, select: { id: true } });
  } catch (e) {
    // The code only: a database error message can repeat what the visitor typed.
    console.error("Service request not saved:", (e as { code?: string }).code ?? "unknown error");
    return {
      attempt,
      error: "We couldn't save your request. What you typed is still here. Please try again in a few minutes.",
      values,
    };
  }

  return { attempt, success: { email: data.email, outsideArea: isOutside(data.postalCode) } };
}

function isOutside(postalCode: string) {
  return !inServiceArea(postalCode);
}
