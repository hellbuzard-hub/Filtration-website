# Pureholt Filtration

_The right filter. At the right time. Without hassle._ Filtration service for homes, hospitality and industrial sites, covering **Air** (HVAC, furnace, commercial), **Water** (residential, commercial, food service) and **Industrial** (hydraulic, oil, dust collection). Customers set up online and we do the visit in person, around Dayton and Springfield, Ohio. Built with Next.js 16 (App Router), TypeScript, Tailwind CSS v4, PostgreSQL with Prisma 7 and Auth.js. Payments (Stripe Checkout) arrive in step 4. Until then no cards are collected, and each visit is billed after it is done, plus sales tax.

## Status

| Step | Scope                                                                                                                               | State   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1    | Project setup, brand and design system, security headers, My filters design                                                         | ✅ done |
| 1b   | Residential sizes and supplier research ([docs/suppliers-and-sizes.md](docs/suppliers-and-sizes.md))                                | ✅ done |
| 2    | Database, catalog, suppliers, accounts, saved My filters page, Air / Water / Industrial divisions, food service, Industrial service | ✅ done |
| 3    | Website: Find my filter, division and product pages                                                                                 | ✅ done |
| 4    | Payments: Stripe Checkout, billing after each visit, webhook                                                                        | next    |
| 5    | Admin and operations: visits, upcoming visits and visit routes, supplier purchase orders, service logs                              |         |
| 6    | Wholesale distribution: trade accounts, volume price tiers, purchase orders and net-30 invoicing                                    |         |
| 7    | Industrial depth: OEM cross-reference catalog (Donaldson, Parker, Hydac, Baldwin) through an industrial distributor                 |         |

## Design system

- **Colors** (in `src/app/globals.css`): media `#f5f8fc` (background), housing `#02224f` (ink and dark bands), clearwater `#0a7fd4` (clean filter) and `#0a63ad` (buttons and links), sediment `#b8892e` (loaded filter, replacement due; never decorative), line `#c8d5e4`.
- **Type:** two families. Marcellus for headings and Archivo for everything else. Figures keep `font-plate`, the expanded width of Archivo, like a stamped rating plate; sizes and part numbers use the condensed width (`font-condensed`). Figures are tabular.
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
- **Commercial food service:** Everpure ice machine cartridges (i2000², i4000², 7FC-S), coffee and espresso cartridges, combi oven scale cartridges, and stainless hood baffle grease filters in 8 sizes.

**Industrial** (starter range; the OEM cross-reference catalog is step 7)

- Spin-on hydraulic filters, spin-on lube and compressor oil filters, dust collector cartridges and polyester felt bags.

Each variant records its main supplier; seven suppliers are seeded with their published terms and a status (prospect, applied, active). Costs stay empty until suppliers quote. Cross-reference part numbers are the commonly published ones and must be checked against the chosen supplier's chart before launch. Industrial and generic food service prices are estimates.

## Website

- **Home** (`/`) introduces the company, the three kinds of place we serve, what happens on a visit, prices and the company values.
- **Services** (`/services`) describes what we do and what the client receives. The list is in `src/lib/services.ts`; the request form reads its choices from it.
- **Pricing** (`/pricing`) shows the home plans, the hotel plans (by written quote) and Industrial service prices.
- **Request service** (`/request`) saves a service request. The owners read requests at `/admin/requests`. The site sends no email or text message.
- **Privacy** (`/privacy`) says what we keep and why.
- **Support** (`/support`) explains how to reach us.
- **Divisions** (`/shop/air`, `/shop/water`, `/shop/industrial`) list every product by category, with its installed price. `/shop` links to all of them.
- **Product pages** (`/products/[slug]`) pick the option and show its installed price: a one-filter Essential visit for air filters, or the amount added to a visit for others. Air filters pick MERV, depth and size, and switching MERV keeps the size. A `?sku=` link opens the page on that option. The specs of the chosen option show on a rating plate.
- **Find my filter** (`/find`) reads what the customer types:
  - a size such as `16x25x1`, `20 × 25` or an actual size like `19.75 x 24.75 x 0.75`, rounded to the nominal size;
  - a part number, compared without punctuation, exact or by prefix of at least 4 characters, against each product's cross-reference list;
  - a refrigerator model number, which we can't map to a filter yet, so its brand prefix narrows the results to that brand's filters and the page says to check the part number;
  - words, matched against names, descriptions and the equipment each filter fits.
- **No shipping.** Pureholt Filtration changes filters on a visit inside the service area, so there is no cart or one-time purchase. Hotels and apartments can ask for delivery without installation. Hydraulic, oil and dust collector filters are on request: we don't fit them. Everyone else sees links to companies that ship to homes, listed in `src/lib/outside-area.ts`. Customers buy from those companies directly.

Catalog pages are prerendered at build time from the database and cached for an hour under the `catalog` tag, so `npm run build` needs a migrated, seeded database.

## Accounts

Email and password sign-in with Auth.js (bcrypt hashes, 8-hour JWT sessions). Sign-in and sign-up are rate limited per IP and per email, and failed sign-ins take the same time whether or not the account exists. `/account` pages require sign-in (checked in `proxy.ts` and again in each page). New accounts are always customers; the first admin comes from `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`.

A customer adds **locations** (a home or business address) and then **filters** at each location: the product and size, where it's installed, quantity, schedule, the date it was last replaced and the plan. Whatever someone picked first (a filter, a plan, a location) travels in the URL through sign-in, sign-up and adding a first address (`src/lib/subscriptions/add-filter.ts`).

## My filters

`/account/subscriptions` is the customer's control panel: every filter on their account, grouped by location, with its lifecycle meter, replacement date, schedule, next visit, plan and price. Per filter, the customer can mark it as due now (this tells nobody, so the notice gives the support address), skip the next visit, change the interval, change the plan, pause or resume. Business locations also set the quantity per visit and show the purchase order. The sidebar lists upcoming visits and a billing table with the total for the next 90 days. A sample page with made-up filters is at `/subscriptions/sample`.

The rules live in `src/lib/subscriptions/` as pure functions with unit tests. Visits are planned 7 days before a filter is due, a skip moves the next visit back one interval, and changing the interval reschedules from the install date. Every change goes through one server action that validates the input, checks the filter belongs to the signed-in customer, applies the same rules and saves the result.

### Plans and the service area

| Plan               | Stored as    | What it is                                                                 | Price                                                       |
| ------------------ | ------------ | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| No plan            | `VALUE`      | Filters saved when we still shipped, or left after Industrial service ends | Nothing is scheduled or charged until a plan is chosen      |
| Essential          | `GOOD`       | We replace one 1-inch filter a visit                                       | $53, $55 or $59 a visit for MERV 8, 11 or 13                |
| Signature          | `GOOD`       | We replace up to two 1-inch filters a visit                                | $65, $69 or $75 a visit for MERV 8, 11 or 13                |
| Reserve            | `BEST`       | We replace up to four 1-inch filters a visit                               | $99, $105 or $115 a visit for MERV 8, 11 or 13              |
| Industrial service | `INDUSTRIAL` | Per business site, one visit every 3 months                                | $279 (Site 10), $649 (Site 30) or $1,850 (Site 100) a visit |

Essential and Signature share one stored plan: a visit with one air filter is billed as Essential, two or more as Signature. Site 10, Site 30 and Site 100 cover up to 10, 30 and 100 air filters. Every home plan adds a one-time $49 setup fee with a home's first visit. Extra 1-inch filters are $12, $14 or $16 by rating. A 2, 4 or 5 inch filter adds $6, $17 or $47. A carbon filter adds $8, and MERV 14 adds $4 to the MERV 13 price. Changing smoke detector batteries adds $49 to a home visit. It is switched off (`SMOKE_BATTERY_OFFERED`) until we hold the State Fire Marshal certificates and the insurance for it. A visit is priced as a whole in `src/lib/subscriptions/visits.ts`: everything on one plan, place and day is one visit, and the highest rating sets the plan price. The setup fee, specialty filters and smoke detector batteries are not tracked in the database yet; step 4 (payments) must add them before charging.

**Essential, Signature, Reserve and Industrial service are offered only within 25 miles of Dayton or Springfield, Ohio.** The rule is a list of 133 ZIP codes whose center point is within 25 miles of either city (`src/lib/service-area/zips.ts`). The list is generated by `scripts/build-service-area.mjs` from GeoNames ZIP coordinates (CC BY 4.0); change the centers or radius there and regenerate it to expand the area. The server refuses these plans for any location outside the list, whatever the browser sends; My filters and the forms show them as not offered. Because the check uses each ZIP's center, an address near the edge can fall either side of the exact 25-mile line.

**Industrial service** is a contract on the location, not a per-filter choice. Starting it moves every filter at the site to the industrial plan, and new filters added there join it. Ending it leaves them with no plan, so nothing is scheduled or charged until the customer chooses Essential, Signature or Reserve per filter. It is offered to business locations in the service area, up to 100 air filters per site; larger sites are quoted.

## Folder structure

```
prisma/
├── schema.prisma                # users, locations, catalog, suppliers, subscriptions, service requests
├── migrations/
├── data/catalog.ts              # catalog and suppliers
└── seed.ts                      # idempotent seed: catalog, admin, optional demo customer
scripts/
├── build-service-area.mjs       # regenerates the service-area ZIP list
└── test-e2e.mjs                 # browser and server-action checks
src/
├── app/
│   ├── layout.tsx, globals.css, icon.png, forbidden.tsx, not-found.tsx
│   ├── api/auth/[...nextauth]/  # Auth.js
│   ├── sitemap.ts, robots.ts, manifest.ts
│   └── (site)/                  # header, footer, mobile bottom nav
│       ├── page.tsx             # home
│       ├── services/            # what we do
│       ├── pricing/             # plan prices
│       ├── request/             # service request form
│       ├── privacy/             # privacy notice
│       ├── support/             # how to reach us
│       ├── find/                # Find my filter
│       ├── shop/                # divisions
│       ├── products/[slug]/     # product pages
│       ├── admin/requests/      # service requests, for the owners
│       ├── subscriptions/sample/  # sample My filters page, no account needed
│       └── account/             # sign-in, sign-up, overview, locations, My filters, add a filter
├── auth.ts, auth.config.ts, proxy.ts
├── components/
│   ├── account/                 # sign-in, location and add-a-filter forms
│   ├── brand/                   # logo, pleated cartridge graphics
│   ├── home/                    # home plan prices, example visit record
│   ├── product/                 # product card, option picker and installed price
│   ├── hub/                     # My filters
│   ├── request/                 # service request form
│   ├── seo/                     # structured data for search engines
│   └── layout/                  # header, footer, bottom nav, find form, links outside our area
└── lib/
    ├── data/catalog.ts          # cached catalog reads and search
    ├── data/subscriptions.ts    # database to My filters mapping
    ├── catalog/                 # divisions, search parsing, SKU helpers
    ├── service-area/            # ZIP codes we visit
    ├── subscriptions/           # scheduling rules, plans, visit prices, sample data
    ├── validation/              # shared zod schemas
    ├── db.ts, auth-guards.ts, today.ts
    ├── services.ts, requests.ts # the services and the request form's choices
    ├── outside-area.ts          # companies that ship filters to homes
    ├── brand.ts, contact.ts     # company name and support address
    ├── env.ts                   # zod-validated environment, read lazily
    ├── http.ts, rate-limit.ts   # same-origin checks, JSON parsing limits, rate limiting
    └── safe-redirect.ts         # same-origin redirect guard
```

## Security baseline

- `next.config.ts` sets a strict Content Security Policy (no third-party scripts, `frame-ancestors 'none'`, `object-src 'none'`, forms may post only to this site and Stripe Checkout), HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`, and adds SRI hashes to scripts. Account, admin and checkout pages are sent with `Cache-Control: private, no-store`.
- All input goes through zod on the server; forms also check on the client for quick feedback. Free text has control characters and angle brackets removed.
- Every query for customer data is scoped to the signed-in user, so one customer can't read or change another's locations or filters by guessing ids. Prices always come from the database.
- Next.js keeps recently visited pages in memory between clicks. Anything that holds a customer's data must start over when the server sends new data or the customer changes (give forms a `key` with the user id), so nothing is left for the next person on a shared computer.
- Account changes are rate limited per user.
- Secrets come from `.env.local` only (see `.env.example`).

## Getting started

Needs Node 22 and PostgreSQL 16.

```bash
npm ci
cp .env.example .env.local     # set DATABASE_URL, AUTH_SECRET and the seed accounts
npm run db:migrate             # create the tables
npm run db:seed                # catalog, suppliers, admin and optional demo customer
npm run dev
```

Checks: `npm run check` runs the format check, lint, typecheck and unit tests; `npm run format` fixes formatting. Then `npm run build`, and with the app running, `npm run test:e2e` (set `BASE_URL` if it isn't on port 3123). CI (`.github/workflows/ci.yml`) runs all of them against the runner's PostgreSQL on every push, and seeds twice to prove the seed is idempotent.

`npm audit` reports a ReDoS advisory in `effect`, a dependency of the Prisma CLI. It is a development tool that never runs in the app, and the only offered fix downgrades Prisma to 6, so it is left until Prisma ships a patched release.

## Releasing

Product text lives in the database, and the build makes its pages from it. So release in this order:

```bash
npm run db:deploy              # new tables and columns
npm run db:seed                # new product text
npm run build
```

On a live database, leave `SEED_DEMO_*` unset. Setting `SEED_ADMIN_*` resets that admin's password to the value you give.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for branches, commit messages, migrations and the checks a change must pass.

## License

Proprietary. Copyright © 2026 Pureholt Filtration. All rights reserved. See [LICENSE](LICENSE).
