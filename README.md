# PureFlow Filtration

Online store for residential and industrial water and air filters, sold one-time or on a replacement subscription. Built with Next.js 16 (App Router), TypeScript and Tailwind CSS v4. Later steps add PostgreSQL with Prisma, Auth.js and Stripe.

## Status

| Step | Scope | State |
| --- | --- | --- |
| 1 | Project setup, brand and design system, security headers, subscription hub design | ✅ done |
| 1b | Residential sizes and supplier research ([docs/suppliers-and-sizes.md](docs/suppliers-and-sizes.md)) | done |
| 2 | Database schema, residential catalog with every size, accounts | next |
| 3 | Storefront: Find my filter, product pages, cart | |
| 4 | Subscriptions: Stripe Checkout in subscription mode, webhook, live subscription hub | |
| 5 | Admin: inventory, orders, subscriptions and upcoming renewals | |
| 6 | Industrial catalog and business accounts (sites, POs, net-30) | |

## Design system

- **Colors** (in `src/app/globals.css`): media `#f3f7f8` (background), housing `#0e2a33` (ink and dark bands), clearwater `#138a8a` (actions, clean filter), sediment `#b8892e` (loaded filter, replacement due; never decorative), line `#c9d6da`.
- **Type:** Archivo, one family. Headlines use the expanded width (`font-plate`), like a stamped rating plate; sizes and part numbers use the condensed width (`font-condensed`). Figures are tabular.
- **Signature graphic:** the pleated cartridge (`PleatCartridge`, `PleatMeter`). Pleats shade from clean to loaded as a filter ages, which is how the site shows time until replacement.
- **Utilities:** `btn` with `btn-primary`, `btn-ink` and `btn-outline`; `rounded-field` (inputs, buttons) and `rounded-panel` (panels); `shadow-lift`; `pb-safe-nav` for the mobile bottom nav.

## Subscription hub

`/account/subscriptions` is the customer's control panel: every subscribed filter, grouped by location (a home or a business site), with its lifecycle meter, replacement date, schedule, next shipment and price. Per filter, the customer can ship now, skip the next delivery, change the interval, pause or resume. Business sites also set the quantity per delivery and show the purchase order. The sidebar lists upcoming deliveries per date and location.

The rules live in `src/lib/subscriptions/schedule.ts` as pure functions with unit tests. Shipments go out 7 days before a filter is due, a skip moves the next shipment back one interval, and changing the interval reschedules from the install date. Each subscription is on one of three plans, set per filter in `plans.ts`: **Value** (shipped, 15% off, free shipping), **Good** (hand delivered, +$5.99 per delivery) and **Best** (hand replaced by a technician, 20% off, +$19.99 per visit covering up to four filters, $2.50 per extra). The hub shows each plan's price per delivery and a billing table. Until step 4 the page runs on sample data (`sample.ts`) and says so on screen.

## Folder structure

```
src/
├── app/
│   ├── layout.tsx               # font, metadata
│   ├── globals.css              # design tokens and utilities
│   ├── icon.svg
│   └── (site)/                  # header, footer, mobile bottom nav
│       ├── page.tsx             # home
│       ├── find/                # Find my filter (search lands in step 3)
│       └── account/subscriptions/  # subscription hub
├── components/
│   ├── brand/                   # logo, pleated cartridge graphics
│   ├── hub/                     # subscription hub
│   └── layout/                  # header, footer, bottom nav, find form
└── lib/
    ├── subscriptions/           # scheduling rules and sample data
    ├── validation/              # shared zod schemas
    ├── env.ts                   # zod-validated environment, read lazily
    ├── http.ts, rate-limit.ts   # same-origin checks, JSON parsing limits, rate limiting
    └── safe-redirect.ts         # same-origin redirect guard
```

## Security baseline

- `next.config.ts` sets a strict Content Security Policy (no third-party scripts, `frame-ancestors 'none'`, `object-src 'none'`, forms may post only to this site and Stripe Checkout), HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`, and adds SRI hashes to scripts. Account, admin and checkout pages are sent with `Cache-Control: private, no-store`.
- All input goes through zod. Free text has control characters and angle brackets removed; image paths must be on this site.
- Secrets come from `.env.local` only (see `.env.example`).

## Getting started

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm run test:unit` and `npm run build`. CI runs all four on every push.
