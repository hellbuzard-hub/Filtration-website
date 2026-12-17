// Runs the daily billing job from the command line:
//   npm run billing:run
// Charges subscription shipments and Industrial service months that are due,
// exactly as POST /api/billing/run does. Safe to run more than once a day.
// Charges nothing, and exits with an error, while payments aren't ready.
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

const { PaymentsNotReady, runBilling } = await import("../src/lib/billing/run");
const { isoDay } = await import("../src/lib/subscriptions/schedule");
const { db } = await import("../src/lib/db");

try {
  const summary = await runBilling(isoDay(Date.now()));
  console.log(JSON.stringify(summary));
} catch (err) {
  if (!(err instanceof PaymentsNotReady)) throw err;
  console.error(`Billing skipped: ${err.message}. Nothing was charged.`);
  process.exitCode = 1;
} finally {
  await db().$disconnect();
}
