-- Why an order is held for review (staff only).
ALTER TABLE "Order" ADD COLUMN "reviewReason" TEXT;

-- Proof that Stripe reaches the webhook with the current signing secret.
CREATE TABLE "WebhookCheck" (
    "id" TEXT NOT NULL,
    "nonce" TEXT NOT NULL,
    "secretHash" TEXT NOT NULL,
    "livemode" BOOLEAN NOT NULL,
    "sessionId" TEXT,
    "eventId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verifiedAt" TIMESTAMP(3),

    CONSTRAINT "WebhookCheck_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WebhookCheck_nonce_key" ON "WebhookCheck"("nonce");

CREATE INDEX "WebhookCheck_secretHash_livemode_verifiedAt_idx" ON "WebhookCheck"("secretHash", "livemode", "verifiedAt");
