# Changelog

Notable changes to Filtronix, newest first. Versions follow the build steps in the [README](README.md#status).

## Unreleased

- New home plans: Base (one filter replaced a visit), Value (up to two) and Best (up to four). Prices depend on the MERV rating. Each adds a one-time $49 setup fee.
- Show the added cost of thicker, carbon, MERV 14 and other specialty filters.
- Add smoke detector battery changes at $25 a home visit. Switched off, so customers don't see it, until we know whether Ohio requires a State Fire Marshal certificate for it.
- Price filters replaced on the same day as one visit. The old Good plan is now Value.
- Industrial service is priced per visit by number of air filters, instead of monthly.
- Stop offering shipped filters: remove the shipped plan, one-time purchases and the cart. Product pages show the installed price. Filters already on the shipped plan have no plan until the customer picks one.
- Link to companies that ship to homes for people outside the service area.
- Apply the Filtronix logo, colors and tagline and clarify online and in-person service. Add /support.
- Rename the storefront to Filtronix and add filtronix@proton.me to the footer.
- Fix: My filters could show an old list until the page was reloaded, after adding a filter or after someone else signed in on the same computer.
- Fix: new customers lost the filter or plan they picked while signing up. The first address is now asked for on the add-a-filter page.
- Fix: more than 100 air filters could be added to an Industrial service site.
- Fix: dates changed to the next day in the evening. They now follow Ohio time.
- Unknown addresses show the site's own page. Signed-in customers skip the sign-in and sign-up pages.
- Keyboard and screen reader fixes in the size picker and location tabs, readable colors, and no fields hidden behind the header or the phone's bottom bar. Plan prices fit small phones.
- The logo has a transparent background.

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
