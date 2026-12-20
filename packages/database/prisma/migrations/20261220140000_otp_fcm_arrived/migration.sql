-- Migration: OTP verification, FCM device tokens, ARRIVED order status
-- DeliveryOtp table
CREATE TABLE IF NOT EXISTS "DeliveryOtp" (
    "id"            TEXT NOT NULL,
    "orderId"       TEXT NOT NULL,
    "otpHash"       TEXT NOT NULL,
    "expiresAt"     TIMESTAMP(3) NOT NULL,
    "attempts"      INTEGER NOT NULL DEFAULT 0,
    "invalidatedAt" TIMESTAMP(3),
    "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeliveryOtp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DeliveryOtp_orderId_key" ON "DeliveryOtp"("orderId");
CREATE INDEX IF NOT EXISTS "DeliveryOtp_orderId_idx" ON "DeliveryOtp"("orderId");

ALTER TABLE "DeliveryOtp" ADD CONSTRAINT "DeliveryOtp_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- DeviceToken table
CREATE TABLE IF NOT EXISTS "DeviceToken" (
    "id"        TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "token"     TEXT NOT NULL,
    "platform"  TEXT NOT NULL DEFAULT 'android',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DeviceToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DeviceToken_token_key" ON "DeviceToken"("token");
CREATE INDEX IF NOT EXISTS "DeviceToken_userId_idx" ON "DeviceToken"("userId");

ALTER TABLE "DeviceToken" ADD CONSTRAINT "DeviceToken_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Add ARRIVED to OrderStatus enum
DO $$ BEGIN
    ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'ARRIVED';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Add arrivedAt to DeliveryAssignment
ALTER TABLE "DeliveryAssignment" ADD COLUMN IF NOT EXISTS "arrivedAt" TIMESTAMP(3);
