"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { startCardSetup, type CardSetupState } from "@/app/(site)/account/payment-actions";

/** Opens Stripe's page to add or replace the card on file. */
export function CardSetupButton({ label }: { label: string }) {
  const [state, action, pending] = useActionState<CardSetupState>(startCardSetup, {});
  return (
    <form action={action}>
      <button type="submit" disabled={pending} className="btn text-sm btn-outline">
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {label}
      </button>
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
