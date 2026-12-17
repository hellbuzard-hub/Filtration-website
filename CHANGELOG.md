# Changelog

Notable changes to PureFlow Filtration, newest first. Versions follow the build steps in the [README](README.md#status).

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
