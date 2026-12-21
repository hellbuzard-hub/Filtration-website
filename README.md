# Filtronix

_The right filter. At the right time. Without hassle._ One supplier for **Air** (HVAC, furnace, commercial), **Water** (residential, commercial, food service) and **Industrial** (hydraulic, oil, dust collection). Sold online and in person, on subscription, delivered and replaced by hand around Dayton and Springfield, Ohio, and later through wholesale distribution. Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4, PostgreSQL with Prisma 7 and Auth.js. Payments run on Stripe Checkout.

## Status

| Step | Scope                                                                                                                                | State   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| 1    | Project setup, brand and design system, security headers, subscription hub design                                                    | ✅ done |
| 1b   | Residential sizes and supplier research ([docs/suppliers-and-sizes.md](docs/suppliers-and-sizes.md))                                 | ✅ done |
| 2    | Database, catalog, suppliers, accounts, saved subscription hub, Air / Water / Industrial divisions, food service, Industrial service | ✅ done |
| 3    | Storefront: Find my filter, division and product pages, cart                                                                         | ✅ done |
| 4    | Payments: Stripe Checkout for one-time orders and subscriptions, monthly Industrial service billing, webhook                         | ✅ done |
| 5    | Admin and operations: orders, upcoming deliveries and technician routes, supplier purchase orders, service logs                      | next    |
| 6    | Wholesale distribution: trade accounts, volume price tiers, purchase orders and net-30 invoicing                                     |         |
| 7    | Industrial depth: OEM cross-reference catalog (Donaldson, Parker, Hydac, Baldwin) through an industrial distributor                  |         |

## Design system

- **Colors** (in `src/app/globals.css`): media `#f3f7f8` (background), housing `#0e2a33` (ink and dark bands), clearwater `#138a8a` (actions, clean filter), sediment `#b8892e` (loaded filter, replacement due; never decorative), line `#c9d6da`.
- **Type:** Archivo, one family. Headlines use the expanded width (`font-plate`), like a stamped rating plate; sizes and part numbers use the condensed width (`font-condensed`). Figures are tabular.
- **Signature graphic:** the pleated cartridge (`PleatCartridge`, `PleatMeter`). Pleats shade from clean to loaded as a filter ages, which is how the site shows time until replacement.
- **Utilities:** `btn` with `btn-primary`, `btn-ink` and `btn-outline`; `rounded-field` (inputs, buttons) and `rounded-panel` (panels); `shadow-lift`; `pb-safe-nav` for the mobile bottom nav.

## Catalog

`prisma/data/catalog.ts` holds the launch catalog: 59 products and 278 variants in three divisions, seeded by `npm run db:seed`. Products removed from the file are marked inactive, never deleted, so old subscriptions keep working.

**Air**

- **Furnace and AC filters:** 57 nominal sizes (35 at 1 inch, 12 at 2, 8 at 4, 2 at 5) in MERV 8, 11 and 13, so 171 SKUs named like `PF-AF-20X25X1-M11`. The 2 and 4 inch sizes cover commercial rooftop units and air handlers.
- **Air purifier filters** for Levoit, Coway, Honeywell, Winix and Blueair.

**Water**

- **Refrigerator filters:** 23 compatible filters by OEM part number (Whirlpool EveryDrop, GE, Samsung, LG, Frigidaire), each with its cross-reference numbers for "find by part number".
- **Whole-house sediment and carbon:** Big Blue 10 and 20 in spun, pleated and string-wound sediment; carbon block; catalytic carbon for chloramine; iron and manganese.
- **Reverse osmosis:** 3, 4 and 5-stage replacement kits, complete kits with 50, 75 or 100 GPD membranes, single membranes and post-filters.
- **Under-sink, shower and pitcher** cartridges.
- **Commercial food service:** genuine Everpure ice machine cartridges (i2000², i4000², 7FC-S), coffee and espresso cartridges, combi oven scale cartridges, and stainless hood baffle grease filters in 8 sizes.

**Industrial** (starter range; the OEM cross-reference catalog is step 7)

- Spin-on hydraulic filters, spin-on lube and compressor oil filters, dust collector cartridges and polyester felt bags.

Each variant records its main supplier; seven suppliers are seeded with their published terms and a status (prospect, applied, active). Costs stay empty until suppliers quote. Cross-reference part numbers are the commonly published ones and must be checked against the chosen supplier's chart before launch. Industrial and generic food service prices are estimates.

## Storefront

- **Divisions** (`/shop/air`, `/shop/water`, `/shop/industrial`) list every product by category, with its starting price and subscription price. `/shop` links to all of them.
- **Product pages** (`/products/[slug]`) pick the option and how to buy: one time at list price, or on a subscription at the Value discount, shipped at the product's rated interval. Air filters pick MERV, depth and size, and switching MERV keeps the size. A `?sku=` link opens the page on that option. The specs of the chosen option show on a rating plate.
- **Find my filter** (`/find`) reads what the customer types:
  - a size such as `16x25x1`, `20 × 25` or an actual size like `19.75 x 24.75 x 0.75`, rounded to the nominal size;
  - a part number, compared without punctuation, exact or by prefix of at least 4 characters, against each product's cross-reference list;
  - a refrigerator model number, which we can't map to a filter yet, so its brand prefix narrows the results to that brand's filters and the page says to check the part number;
  - words, matched against names, descriptions and the equipment each filter fits.
- **Cart:** a slide-in panel on a native `<dialog>`, saved in the browser. It holds a SKU, quantity and one-time or subscription per line, and lets the customer switch between them. Each time it opens, `POST /api/cart/price` prices it from the database (same-origin only, rate limited, SKUs, quantities and modes only), so an edited price in the browser is replaced and unsold items are removed with a note. The panel shows shipping and links to checkout.

Catalog pages are prerendered at build time from the database and cached for an hour under the `catalog` tag, so `npm run build` needs a migrated, seeded database.

## Accounts

Email and password sign-in with Auth.js (bcrypt hashes, 8-hour JWT sessions). Sign-in and sign-up are rate limited per IP and per email, and failed sign-ins take the same time whether or not the account exists. `/account` pages require sign-in (checked in `proxy.ts` and again in each page). New accounts are always customers; the first admin comes from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

A customer adds **locations** (a home or business address) and then **filters** at each location: the product and size, where it's installed, quantity, schedule, the date it was last replaced and the plan.

## Subscription hub

`/account/subscriptions` is the customer's control panel: every subscribed filter, grouped by location, with its lifecycle meter, replacement date, schedule, next delivery, plan and price. Per filter, the customer can send now, skip the next delivery, change the interval, change the plan, pause or resume. Business locations also set the quantity per delivery and show the purchase order. The sidebar lists upcoming deliveries and a billing table with the total for the next 90 days. A sample hub with made-up filters is at `/subscriptions/sample`.

The rules live in `src/lib/subscriptions/` as pure functions with unit tests. Shipments go out 7 days before a filter is due, a skip moves the next delivery back one interval, and changing the interval reschedules from the install date. Every change goes through one server action that validates the input, checks the filter belongs to the signed-in customer, applies the same rules and saves the result.

### Plans and the service area

| Plan               | How it arrives                                            | Price                                                            |
| ------------------ | --------------------------------------------------------- | ---------------------------------------------------------------- |
| Value              | Shipped; the customer swaps it                            | 15% off, free shipping                                           |
| Good               | Hand delivered; old filter taken for recycling            | 15% off, +$5.99 per delivery                                     |
| Best               | Hand replaced by a technician                             | 20% off, +$19.99 per visit for up to 4 filters, $2.50 each after |
| Industrial service | Per business site: technicians replace every filter there | $149 per site per month, filters 25% off, no visit fees          |

**The Good and Best fee is charged once per visit, not per subscription.** A visit is everything due at one location on one day. With both plans on a visit, only the higher fee is charged, because the technician who comes for the Best filters hands over the Good ones too. The four filters that Best's fee covers are counted across the whole visit. Filters due on different days are separate visits. The rule is `visitFees` in `src/lib/subscriptions/plans.ts`, used by billing and by the hub's totals.

**Good, Best and Industrial service are offered only within 25 miles of Dayton or Springfield, Ohio.** The rule is a list of 133 ZIP codes whose center point is within 25 miles of either city (`src/lib/service-area/zips.ts`). The list is generated by `scripts/build-service-area.mjs` from GeoNames ZIP coordinates (CC BY 4.0); change the centers or radius there and regenerate it to expand the area. The server refuses these plans for any location outside the list, whatever the browser sends; the hub and forms show them as not offered. Because the check uses each ZIP's center, an address near the edge can fall either side of the exact 25-mile line.

**Industrial service** is a contract on the location, not a per-filter choice. Starting it moves every filter at the site to the industrial plan, and new filters added there join it. Ending it moves them to Value, and the customer can then choose Good or Best per filter. It is offered to business locations in the service area, up to 150 filters per site; larger sites are quoted. The hub's billing table shows the monthly site charge.

## Payments

Card details never reach this server: customers pay on Stripe Checkout, and the app keeps only the Stripe customer and payment method ids and the card's brand, last 4 digits and expiry for display.

- **Checkout** (`/checkout`) shows the cart, where it ships and the total. `POST /api/checkout` prices the cart again from the database and compares it with the total the customer saw; if anything changed it returns the new cart instead of charging. It then saves a pending order and its lines and opens a Checkout session for exactly those amounts. A guest can buy one time and enters the address on Stripe's page. Subscriptions need an account and a saved location, so the filters can be scheduled there.
- **Shipping:** free on any order with a subscription line or of $49 or more, otherwise $6.99 flat (`src/lib/cart/shipping.ts`). This is a launch proposal. **Sales tax isn't collected yet;** set up Stripe Tax or a tax service before taking real orders.
- **The webhook** (`POST /api/webhooks/stripe`) checks Stripe's signature with `constructEvent` on the raw body and handles each event once: the event id is saved in the same transaction as its changes. A paid Checkout marks the order paid, saves the shipping address and card, and creates a subscription for each subscription line, scheduled from today at the product's rated interval. The success page (`/checkout/success`) also reads the session from Stripe, so the order shows as paid even if the webhook is late.
- **A card on file** (`/account`, Payment) is added or replaced through Checkout in setup mode. A subscription bought at checkout saves its card for later charges.
- **Renewals and Industrial service** are billed by `runBilling` (`src/lib/billing/`), once a day. Each location's subscriptions due on the same ship date become one renewal order, charged off session to the card on file; when it's paid, the next delivery moves forward one interval. There's one order per location and day, so a filter booked for a day that was already charged moves to the next day's run, where it shares that visit and its fee; a filter the first order paid for isn't charged again for the same day. Each Industrial service site is billed $149 a month from the day service started, one order per month. The order's unique billing key (`renewal:{location}:{date}` or `service:{location}:{month}`) and Stripe idempotency keys stop a second run from charging twice.
- **Failed charges:** the customer sees a notice in the hub with the reason and a link to update the card. A failed order is tried again once a day up to 4 times, or at the next daily run after the customer changes the card. A charge whose outcome is unknown (a timeout, a Stripe outage) is left alone and flagged for review after a day rather than tried again.
- **Refunds:** a full refund made in the Stripe dashboard marks the order refunded; a partial refund leaves it paid. A refund that arrives before its payment is recorded is answered with 409, so Stripe sends it again later.
- **Held for review:** a payment that doesn't match its order (another amount, currency, customer or payment, a payment after the checkout was cancelled, or an order already flagged) is kept and the order marked paid, but `needsReview` is set with a `reviewReason` and nothing else happens: no subscription starts, no card is saved, a renewal doesn't move the next delivery forward and Industrial service doesn't count the month as paid. The success page and the order history say a person is checking the order. Releasing a held order is for the admin pages in step 5.
- **Sandbox and live are kept apart:** orders, subscriptions, Industrial sites and the saved Stripe customer record the mode they were made in. An event from the other mode is acknowledged and ignored, the billing run charges only what belongs to the current mode, and a card saved in one mode isn't offered in the other.
- **Repeated and late events:** each event id is recorded once in the same transaction as its changes, every change is a conditional update on the order's current state, and a retried charge first settles the previous attempt's payment with Stripe, so a duplicate, a delay or a race can't charge or fulfil twice.
- Order history is at `/account/orders`.

### When payments are on

Checkout, saving a card and the billing run all go through one readiness check (`src/lib/payments/readiness.ts`). Payments stay off, and customers see that payment isn't switched on yet, until:

1. `STRIPE_SECRET_KEY` is a secret key (`sk_test_` or `sk_live_`) and `STRIPE_WEBHOOK_SECRET` a signing secret (`whsec_`);
2. Stripe accepts the key and reports the same mode (checked with a balance request, kept 10 minutes);
3. with a sandbox key, the database holds no live payments or customers;
4. a webhook test event signed with the current signing secret has arrived. An admin sends it from `/admin/payments`: the site creates a Checkout session that asks for no payment, with a one-time code in its metadata, and expires it at once. Stripe then sends `checkout.session.expired`, and the webhook accepts it as proof only if the signature, mode, session, code and signing secret all match. Nothing is charged. A new signing secret needs a new test event.

If Stripe can't be reached, checkout says to try again in a few minutes. The billing run also needs `ALLOW_SANDBOX_BILLING=true` to charge in sandbox, and never makes sandbox charges on the production deployment. Error logs carry the error type, code and request id, never the message, so card, customer and key details stay out of them. Checkout sessions expire 35 minutes after they are created, 5 minutes more than Stripe's 30-minute minimum, to allow for clock drift and request time.

### Payments setup

1. In the Stripe dashboard (test mode until launch), copy the secret key into `STRIPE_SECRET_KEY`.
2. Add a webhook endpoint at `https://<your-site>/api/webhooks/stripe` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `payment_intent.succeeded`, `payment_intent.payment_failed` and `charge.refunded`, and copy its signing secret into `STRIPE_WEBHOOK_SECRET`. Locally, `stripe listen --forward-to localhost:3000/api/webhooks/stripe` prints one.
3. Set `CRON_SECRET` (`openssl rand -hex 32`) and call `POST /api/billing/run` with `Authorization: Bearer <CRON_SECRET>` once a day, from the host's scheduler. `npm run billing:run` does the same from a shell.
4. Sign in as an admin, open `/admin/payments` and send a test event. The page shows the mode, whether Stripe accepted the key, whether the webhook is verified, and whether checkout and the billing run are on.

Without the keys or the test event, the store works and checkout says payment isn't switched on yet.

**Testing without keys:** the browser checks run against [stripe-mock](https://github.com/stripe/stripe-mock), which accepts the same requests as Stripe and returns fixed responses. Install it with `go install github.com/stripe/stripe-mock@v0.208.0`, run `stripe-mock -http-port 12111`, and set `STRIPE_SECRET_KEY` to any `sk_test_` key of 16 or more characters after the prefix, `STRIPE_API_BASE=http://localhost:12111` and `ALLOW_SANDBOX_BILLING=true`. The e2e script sends the webhook test event and the other signed events itself and stands in for Stripe's payment page. `STRIPE_API_BASE` is refused with a live key.

## Folder structure

```
prisma/
├── schema.prisma                # users, locations, catalog, suppliers, subscriptions, orders
├── migrations/
├── data/catalog.ts              # residential catalog and suppliers
└── seed.ts                      # idempotent seed: catalog, admin, optional demo customer
scripts/
├── build-service-area.mjs       # regenerates the service-area ZIP list
├── run-billing.ts               # runs the daily billing from a shell
├── vercel-build.mjs             # Vercel build: migrations and seed, then next build
└── test-e2e.mjs                 # browser and server-action checks
src/
├── app/
│   ├── layout.tsx, globals.css, icon.svg, forbidden.tsx
│   ├── api/auth/[...nextauth]/  # Auth.js
│   ├── api/cart/price/          # prices a cart from the database
│   ├── api/checkout/            # opens a Stripe Checkout session
│   ├── api/webhooks/stripe/     # Stripe events
│   ├── api/billing/run/         # daily renewals and Industrial service billing
│   ├── sitemap.ts, robots.ts
│   └── (site)/                  # header, footer, mobile bottom nav
│       ├── page.tsx             # home
│       ├── find/                # Find my filter
│       ├── shop/                # divisions
│       ├── products/[slug]/     # product pages
│       ├── checkout/            # checkout and order confirmation
│       ├── subscriptions/sample/  # sample hub, no account needed
│       └── account/             # sign-in, sign-up, overview, payment, orders, locations, hub, add a filter
├── auth.ts, auth.config.ts, proxy.ts
├── components/
│   ├── account/                 # sign-in, location and add-a-filter forms
│   ├── brand/                   # logo, pleated cartridge graphics
│   ├── cart/                    # cart store, provider, drawer, header button
│   ├── checkout/                # checkout page
│   ├── orders/                  # order details
│   ├── product/                 # product card, option picker and buy panel
│   ├── hub/                     # subscription hub
│   └── layout/                  # header, footer, bottom nav, find form
└── lib/
    ├── data/catalog.ts          # cached catalog reads and search
    ├── data/subscriptions.ts    # database to hub mapping
    ├── data/orders.ts, data/billing.ts  # order pages and the hub's payment notice
    ├── catalog/                 # divisions, search parsing, SKU helpers
    ├── cart/                    # cart rules, server pricing and shipping
    ├── checkout/                # starts a Checkout session for a priced cart
    ├── payments/                # webhook handling, order updates, saved cards, decline messages
    ├── billing/                 # renewal and Industrial service billing rules and runs
    ├── stripe.ts                # Stripe client
    ├── service-area/            # hand delivery and replacement ZIP codes
    ├── subscriptions/           # scheduling rules, plans, sample data
    ├── validation/              # shared zod schemas
    ├── db.ts, auth-guards.ts, today.ts
    ├── env.ts                   # zod-validated environment, read lazily
    ├── http.ts, rate-limit.ts   # same-origin checks, JSON parsing limits, rate limiting
    └── safe-redirect.ts         # same-origin redirect guard
```

## Security baseline

- `next.config.ts` sets a strict Content Security Policy (no third-party scripts, `frame-ancestors 'none'`, `object-src 'none'`, forms may post only to this site and Stripe Checkout), HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`, and adds SRI hashes to scripts. Account, admin and checkout pages are sent with `Cache-Control: private, no-store`.
- All input goes through zod on the server; forms also check on the client for quick feedback. Free text has control characters and angle brackets removed.
- Every query for customer data is scoped to the signed-in user, so one customer can't read or change another's locations or filters by guessing ids. Prices always come from the database.
- Account changes are rate limited per user, and checkout per IP. Counts are kept in PostgreSQL (`src/lib/rate-limit.ts`), so every server instance shares them; keys are stored as SHA-256 hashes, never as emails or IPs.
- No card data touches the app: payment happens on Stripe Checkout, webhooks are verified with Stripe's signature, and the billing endpoint needs `CRON_SECRET`, compared in constant time.
- Secrets come from `.env.local` only (see `.env.example`).

## Getting started

Needs Node 22 and PostgreSQL 16.

```bash
npm ci
cp .env.example .env.local     # set DATABASE_URL, AUTH_SECRET, CRON_SECRET and the seed accounts
npm run db:migrate             # create the tables
npm run db:seed                # catalog, suppliers, admin and optional demo customer
npm run dev
```

Checks: `npm run check` runs the format check, lint, typecheck and unit tests; `npm run format` fixes formatting. Then `npm run build`, and with the app freshly started, `npm run test:e2e` (set `BASE_URL` if it isn't on port 3123; it needs stripe-mock, see [Payments setup](#payments-setup)). `npm run test:readiness` starts its own servers on port 3124 with missing, malformed, refused and unproved Stripe settings and checks that payments stay off. CI (`.github/workflows/ci.yml`) runs all of them against the runner's PostgreSQL and stripe-mock on every push, and seeds twice to prove the seed is idempotent.

`npm audit` reports a ReDoS advisory in `effect`, a dependency of the Prisma CLI. It is a development tool that never runs in the app, and the only offered fix downgrades Prisma to 6, so it is left until Prisma ships a patched release.

## Deploying (Vercel and Neon)

The site runs on Vercel with a Neon PostgreSQL database added from the Vercel Marketplace, which sets `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, used for migrations).

- `vercel.json` runs functions in Cleveland (`cle1`), next to a Neon database in AWS `us-east-2` (Ohio), and schedules the daily billing run at 6:00 New York time. It also turns off automatic preview deployments of the `claude/pureflow-filtration-store` work branch: previews share the production database without migrating it, so that branch's new columns would be missing there. The schedule calls `POST /api/billing/run`; Vercel sends `CRON_SECRET` with it, and the route refuses any call without it.
- The build command is `npm run vercel-build` (`scripts/vercel-build.mjs`). On production builds it applies pending migrations and runs the seed before `next build`, because catalog pages are prerendered from the database. Preview builds skip both, since they share the production database unless Neon preview branches are switched on.
- Environment variables to set in the Vercel project: `AUTH_SECRET`, `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL` (the production address, with `https://`) and, once payments are switched on, `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`. `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` create the admin on the next production build. Never set the `SEED_DEMO_*` variables, `STRIPE_API_BASE` or `ALLOW_SANDBOX_BILLING` there.
- Node 22 (`engines` in `package.json`), the version CI tests.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, commit messages, migrations and the checks a change must pass.

## License

Proprietary. Copyright © 2026 Filtronix. All rights reserved. See [LICENSE](LICENSE).
