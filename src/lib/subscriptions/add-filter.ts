/**
 * What the add-a-filter form opens on: the filter, plan and location the
 * customer picked. It travels in the URL through sign-in, sign-up and adding a
 * first location, so it's untrusted: anything malformed is dropped.
 */
export type FilterChoice = { sku?: string; plan?: "good" | "best"; location?: string };

const SHAPE: Record<keyof FilterChoice, RegExp> = {
  sku: /^[A-Z0-9-]{3,40}$/,
  plan: /^(good|best)$/,
  location: /^[a-z0-9]{20,40}$/i,
};

export function readChoice(params: Record<string, unknown>): FilterChoice {
  return Object.fromEntries(
    Object.entries(SHAPE).flatMap(([key, shape]) => {
      const value = params[key];
      return typeof value === "string" && shape.test(value) ? [[key, value]] : [];
    }),
  );
}

const withQuery = (path: string, params: Record<string, string>) => {
  const query = new URLSearchParams(params).toString();
  return query ? `${path}?${query}` : path;
};

export const addFilterUrl = (choice: FilterChoice = {}) => withQuery("/account/subscriptions/new", choice);

/** Signing up first. Someone already signed in goes straight on to the form. */
export const signUpUrl = (choice: FilterChoice = {}) =>
  withQuery("/account/register", { callbackUrl: addFilterUrl(choice) });
