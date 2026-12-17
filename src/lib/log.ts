import Stripe from "stripe";

// Error logs carry what went wrong and where, never an error's message or
// data: Stripe messages can quote part of a key or what a customer typed,
// and database errors can quote the values in a query (emails, addresses).

/** An error's kind and codes, safe to log. */
export function errorSummary(err: unknown): string {
  if (err instanceof Stripe.errors.StripeError) {
    return [
      err.type,
      err.code,
      err.statusCode && `status ${err.statusCode}`,
      err.requestId && `request ${err.requestId}`,
    ]
      .filter(Boolean)
      .join(", ");
  }
  if (err && typeof err === "object") {
    const e = err as { name?: unknown; code?: unknown; meta?: { modelName?: unknown } };
    if (typeof e.code === "string" && /^P\d{4}$/.test(e.code)) {
      return `database ${e.code}${typeof e.meta?.modelName === "string" ? ` on ${e.meta.modelName}` : ""}`;
    }
    if (typeof e.name === "string") return typeof e.code === "string" ? `${e.name} ${e.code}` : e.name;
  }
  return "unknown error";
}

/** Where the error was raised: its stack without the first line, which holds the message. */
function frames(err: unknown) {
  if (!(err instanceof Error) || !err.stack) return "";
  const lines = err.stack.split("\n").filter((l) => /^\s+at /.test(l));
  return lines.length ? `\n${lines.slice(0, 8).join("\n")}` : "";
}

/** Logs a failure with a safe summary of the error. */
export function logError(context: string, err: unknown) {
  console.error(`${context} (${errorSummary(err)})${frames(err)}`);
}
