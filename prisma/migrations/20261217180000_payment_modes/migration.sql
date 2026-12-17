-- Keep Stripe test mode (sandboxes) and live mode apart. Orders, subscriptions,
-- Industrial service contracts and saved cards record the mode they were made
-- in; events, charges and billing runs only touch records of their own mode.
-- Existing rows were made before live payments, so they default to test mode.

ALTER TABLE "User" ADD COLUMN "stripeLivemode" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Location" ADD COLUMN "serviceLivemode" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Subscription" ADD COLUMN "livemode" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Order" ADD COLUMN "livemode" BOOLEAN NOT NULL DEFAULT false;

-- One renewal or service order per location and due date in each mode.
DROP INDEX "Order_billingKey_key";
CREATE UNIQUE INDEX "Order_livemode_billingKey_key" ON "Order"("livemode", "billingKey");
