"use client";

import { useActionState, useId } from "react";
import { Loader2 } from "lucide-react";
import { startCardSetup, type CardSetupState } from "@/app/(site)/account/payment-actions";

/**
 * Opens Stripe's page to add or replace the card on file. While payments
 * aren't ready the button is off and says why (the action checks again).
 */
export function CardSetupButton({ label, unavailable }: { label: string; unavailable?: string }) {
  const [state, action, pending] = useActionState<CardSetupState>(startCardSetup, {});
  const id = useId();
  return (
    <form action={action}>
      <button
        type="submit"
        disabled={pending || !!unavailable}
        aria-describedby={unavailable ? id : undefined}
        className="btn text-sm btn-outline"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {label}
      </button>
      {unavailable && (
        <p id={id} className="mt-2 text-sm text-housing-500" data-testid="card-setup-unavailable">
          {unavailable}
        </p>
      )}
      {state.error && (
        <p role="alert" className="mt-2 text-sm text-alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
