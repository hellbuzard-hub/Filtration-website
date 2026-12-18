# Filtronix on Cloudflare Workers

The root Wrangler configuration targets **pureflow-filtration-staging**. Public URLs are disabled. It has no production route and no scheduled trigger. Leave the existing store in place until the new deployment passes the checks below.

## Prepare an isolated preview

1. Use Node 22 and the branch with the OpenNext adapter and Wrangler in its lockfile. Run `npm ci`. Keep the normal Next.js build available for regression tests.
2. Use a disposable PostgreSQL database with no customer records. Check the target before running `npm run db:deploy` and `npm run db:seed`. Never run the Vercel production build script against a staging database.
3. Set `NEXT_PUBLIC_SITE_URL` to the preview origin and `SUPPORT_EMAIL` to the confirmed customer inbox **before building**. The catalog and support pages can be generated during the build. Keep the URL consistent at runtime.
4. Use a unique staging `AUTH_SECRET` and a separate database connection. Put local runtime secrets in ignored `.dev.vars` and deployed runtime secrets in the staging Worker's encrypted secret settings. Keep production values, local files, seed credentials and Stripe keys out of source control and build output.
5. Keep `PUREFLOW_ENV=staging` on the Worker and leave both Stripe secrets absent for the first pass. Use isolated sandbox credentials only after the payment safeguards are included. Keep `ALLOW_SANDBOX_BILLING` unset and the scheduler disabled. The Stripe webhook path is `/api/webhooks/stripe`. Use a dedicated sandbox endpoint and signing secret for this deployment.

## Verify the release candidate

Run these from the project root with the locked dependencies. The build selects the Workers Prisma client and scans the output for secrets. The dry run creates a local bundle without uploading it.

```sh
npm run check
node --test cloudflare/billing/worker.test.mjs cloudflare/smoke.test.mjs
npm run cf:build
npm run cf:dry-run
npm run cf:preview
```

In another terminal run `node cloudflare/smoke.mjs http://localhost:8787` with the actual preview origin. The check reads public pages and verifies that private pages redirect anonymous visitors to sign-in on the same origin. It never sends credentials or starts a payment.

Before opening traffic, verify sign-in, customer and admin permissions, all three catalog divisions, cart totals and the support link. Test payment refusal without secrets. With the sandbox configured, verify signed webhook delivery, duplicate events, checkout, refunds and cancellation. Check CPU usage on sign-in and checkout before picking a hosting plan.

## Switch and rollback

- Configure the production hostname, database, runtime secrets and Stripe endpoint separately from staging. Verify the production guard and ensure only the intended endpoint can handle live events. Keep a database backup and check that the previous build can read any new schema before routing traffic.
- Keep a single billing scheduler. Reconcile the last run, stop the old trigger and verify it has stopped before enabling a replacement. The separate Worker in `cloudflare/billing` calls only its bound storefront. Its default configuration has no timer, no public URL and billing disabled.
- For an approved production switch, use a separate production config with the production service binding. Store a matching random `CRON_SECRET` of at least 32 characters on both Workers. Set `BILLING_ENABLED` to `"true"` and `crons` to `["0 10,11 * * *"]`. The handler checks the scheduled time in New York and accepts only 6 am. Verify the next run and review held or uncertain payments before retrying.
- For rollback, disable the new timer first. Restore the old origin and webhook delivery, verify login and payment records, then resume just one scheduler. Do not replay charges to repair a missed notification.
