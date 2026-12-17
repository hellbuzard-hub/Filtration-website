// Runs the daily billing job from the command line:
//   npm run billing:run
// Charges subscription shipments and Industrial service months that are due,
// exactly as POST /api/billing/run does. Safe to run more than once a day.
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const { runBilling } = await import("../src/lib/billing/run");
const { isoDay } = await import("../src/lib/subscriptions/schedule");
const { db } = await import("../src/lib/db");

const summary = await runBilling(isoDay(Date.now()));
console.log(JSON.stringify(summary));
await db().$disconnect();
