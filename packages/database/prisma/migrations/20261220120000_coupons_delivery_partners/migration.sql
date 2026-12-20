-- Coupons engine, delivery-partner status/availability, order discount, READY_FOR_DISPATCH.
-- Additive only: no existing column is dropped or rewritten.

-- AlterEnum
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'READY_FOR_DISPATCH' BEFORE 'SHIPPED';

-- CreateEnum
CREATE TYPE "CouponScope" AS ENUM ('ALL', 'PRODUCTS', 'CATEGORIES');

-- AlterTable User
ALTER TABLE "User" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "isAvailable" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "User_role_idx" ON "User"("role");

-- AlterTable Order
ALTER TABLE "Order" ADD COLUMN "discountAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN "couponCode" TEXT;
CREATE INDEX "Order_userId_idx" ON "Order"("userId");
CREATE INDEX "Order_status_createdAt_idx" ON "Order"("status", "createdAt");

-- AlterTable DeliveryAssignment
ALTER TABLE "DeliveryAssignment" ADD COLUMN "acceptedAt" TIMESTAMP(3),
ADD COLUMN "autoAssigned" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX "DeliveryAssignment_deliveryBoyId_idx" ON "DeliveryAssignment"("deliveryBoyId");

-- AlterTable Coupon (existing rows keep working; existing codes are normalised to upper case)
ALTER TABLE "Coupon" ADD COLUMN "name" TEXT NOT NULL DEFAULT '',
ADD COLUMN "description" TEXT,
ADD COLUMN "minOrderAmount" DECIMAL(10,2),
ADD COLUMN "maxDiscountAmount" DECIMAL(10,2),
ADD COLUMN "perCustomerLimit" INTEGER,
ADD COLUMN "usedCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "scope" "CouponScope" NOT NULL DEFAULT 'ALL';
UPDATE "Coupon" SET "code" = UPPER("code") WHERE "code" <> UPPER("code")
  AND NOT EXISTS (SELECT 1 FROM "Coupon" c2 WHERE c2."code" = UPPER("Coupon"."code"));

-- CreateTable CouponProduct
CREATE TABLE "CouponProduct" (
    "couponId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    CONSTRAINT "CouponProduct_pkey" PRIMARY KEY ("couponId","productId")
);
CREATE INDEX "CouponProduct_productId_idx" ON "CouponProduct"("productId");
ALTER TABLE "CouponProduct" ADD CONSTRAINT "CouponProduct_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CouponProduct" ADD CONSTRAINT "CouponProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable CouponCategory
CREATE TABLE "CouponCategory" (
    "couponId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    CONSTRAINT "CouponCategory_pkey" PRIMARY KEY ("couponId","categoryId")
);
CREATE INDEX "CouponCategory_categoryId_idx" ON "CouponCategory"("categoryId");
ALTER TABLE "CouponCategory" ADD CONSTRAINT "CouponCategory_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CouponCategory" ADD CONSTRAINT "CouponCategory_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateTable CouponRedemption
CREATE TABLE "CouponRedemption" (
    "id" TEXT NOT NULL,
    "couponId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "discountAmount" DECIMAL(10,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CouponRedemption_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CouponRedemption_orderId_key" ON "CouponRedemption"("orderId");
CREATE INDEX "CouponRedemption_couponId_userId_idx" ON "CouponRedemption"("couponId", "userId");
ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CouponRedemption" ADD CONSTRAINT "CouponRedemption_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
