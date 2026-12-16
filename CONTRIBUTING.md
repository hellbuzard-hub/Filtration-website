# Contributing

## Setup

Follow **Getting started** in the [README](README.md). Use Node 22 (`nvm use` reads `.nvmrc`) and PostgreSQL 16.

## Branches

- Work on a feature branch named for the change, such as `feature/find-my-filter` or `fix/hub-billing-total`.
- Open a pull request into `main`. Keep each one to a single concern, and add a line to [CHANGELOG.md](CHANGELOG.md) for anything a customer or operator would notice.
- Don't commit generated files: `src/generated/prisma`, `.next`, `next-env.d.ts`.

## Commit messages

- Imperative subject under about 72 characters: "Add RO replacement kits", not "Added kits".
- A body that says why, when the subject alone doesn't.
- One logical change per commit.

## Database changes

- Change `prisma/schema.prisma`, then run `npm run db:migrate -- --name short_description`, and commit the new folder in `prisma/migrations/` with the schema change.
- Never edit a migration that has been pushed. Add a new one.
- Catalog changes go in `prisma/data/catalog.ts`. The seed is idempotent and retires products removed from the file rather than deleting them, so keep it that way.
- The service-area ZIP list is generated: change `scripts/build-service-area.mjs` and run `npm run service-area`.

## Before you push

```bash
npm run format     # Prettier
npm run check      # format check, lint, typecheck, unit tests
npm run build
npm run test:e2e   # with the app running and the database seeded
```

CI runs the same steps on every push, and a pull request must be green to merge.

## Security rules

- Validate every input with zod on the server, even if the form already checks it.
- Scope every query for customer data to the signed-in user inside the query itself.
- Prices come from the database, never from the browser.
- Never handle card data; payments go through Stripe Checkout.
- Secrets live in `.env.local` only. Add new variables to `.env.example` with a placeholder value.
