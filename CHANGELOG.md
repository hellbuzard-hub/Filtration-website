# Changelog

Notable changes to Filtronix, newest first. Versions follow the build steps in the [README](README.md#status).

## Unreleased

- Apply the Filtronix logo, colors and tagline and clarify online and in-person service.
- Use filtronix@proton.me for customer support and the storefront footer.
- Rename the storefront and customer order descriptions to Filtronix.

- Charge the Good and Best visit fee once per visit, not once per subscription. Filters due at the same location on the same day share one fee, and the four filters Best's fee covers are counted across the visit. Renewals, shipments repriced after a cancellation, and the hub's totals all follow it.
- Bill and send a filter booked for a day that was already charged ("Book a visit now", after the morning's run). Every later run skipped it; now the next day's run picks it up. A filter that was itself charged that day isn't charged again.
- Payments stay off until both Stripe secrets are set, Stripe accepts the key in the expected mode, and a signed webhook test event sent from the new admin page (`/admin/payments`) has arrived. Checkout, saving a card and the billing run share this check.
- Sandbox and live payments are kept apart: orders, subscriptions, Industrial sites and saved cards record their Stripe mode, and events or charges from the other mode are ignored. Sandbox keys are refused on a database with live payments, and sandbox billing never runs on the production deployment or without `ALLOW_SANDBOX_BILLING=true`.
- A payment that doesn't match its order, or that arrives after the checkout was cancelled, is kept but held for review: nothing ships, no subscription starts, the card isn't changed and renewals don't move forward. The success page and order history say so.
- Repeated, late and simultaneous Stripe events can't charge or fulfil twice, a retried renewal settles its earlier payment first, and an early refund is retried by Stripe.
- Checkout sessions expire after 35 minutes, leaving a margin above Stripe's 30-minute minimum.
- Error logs leave out messages, so keys and customer details stay out of them.

## 0.4.0: Payments

- Checkout on Stripe Checkout for one-time orders and subscriptions. The server prices the cart again and refuses to charge if the total changed. Guests can buy one time; subscriptions need an account and a saved location.
- Shipping: free with a subscription or on orders of $49 or more, otherwise $6.99.
- A signed Stripe webhook that records each event once and marks orders paid, failed, expired or refunded, and creates the subscriptions bought at checkout.
- A card on file, added or replaced from the account page, and an order history.
- Daily billing for subscription renewals and monthly Industrial service, charged off session with idempotency keys, with retries and a payment notice in the hub when a charge fails. Industrial service now needs a card on file.
- Browser checks for payments run against stripe-mock, locally and in CI.
- Ready for Vercel and Neon: rate limits counted in PostgreSQL so every server instance shares them, a production build that migrates and seeds first, and a daily billing schedule.

## 0.3.0: Storefront

- Shop pages for Air, Water and Industrial, with list and subscription prices.
- Product pages with an option picker and one-time or subscription purchase. Air filters pick MERV, depth and size.
- Find my filter searches by nominal or actual size, by part number, by refrigerator model brand and by words.
- A cart saved in the browser and re-priced from the database each time it opens.
- Sitemap and robots.txt.
- Repository tooling: Prettier formatting checked in CI, Dependabot, a contributing guide, a pull request template, editor settings and this changelog.

## 0.2.0: Database, catalog and accounts

- PostgreSQL schema and migrations for users, locations, the catalog, suppliers and subscriptions.
- Launch catalog: 59 products and 278 options across Air, Water (including commercial food service) and Industrial, with 7 researched suppliers.
- Sign-in and sign-up, locations, and the saved subscription hub.
- Good and Best plans and Industrial service limited to 25 miles of Dayton or Springfield, Ohio.
- Industrial service: a monthly contract per business site.
- CI against the runner's PostgreSQL, with browser checks.

## 0.1.0: Foundation

- Brand and design system, security headers and content security policy.
- Subscription hub design with Value, Good and Best plans.
- Residential size and supplier research.
