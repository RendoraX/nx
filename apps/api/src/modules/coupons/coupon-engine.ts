import { HttpError } from "../../middleware/error.middleware";
import { percentOf, toPaise, type Paise } from "../../lib/money";

/**
 * Coupon rules — the only place discounts are calculated. Used by the cart preview endpoint and,
 * authoritatively, inside the checkout transaction. Never trusts amounts from the client: it is
 * given the cart lines priced from the database.
 */

export type CouponStatus = "ACTIVE" | "SCHEDULED" | "EXPIRED" | "DISABLED" | "EXHAUSTED";

export interface CouponRow {
  id: string;
  code: string;
  name: string;
  percentage: number | null;
  fixedAmount: unknown;
  minOrderAmount: unknown;
  maxDiscountAmount: unknown;
  startsAt: Date;
  expiresAt: Date;
  usageLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  isActive: boolean;
  scope: "ALL" | "PRODUCTS" | "CATEGORIES";
  products?: Array<{ productId: string }>;
  categories?: Array<{ categoryId: string }>;
}

export interface CouponLine {
  productId: string;
  categoryId: string;
  lineTotalPaise: Paise;
}

export function normaliseCode(code: unknown) {
  return String(code ?? "").trim().toUpperCase();
}

export function couponStatus(c: Pick<CouponRow, "isActive" | "startsAt" | "expiresAt" | "usageLimit" | "usedCount">, now = new Date()): CouponStatus {
  if (!c.isActive) return "DISABLED";
  if (c.expiresAt <= now) return "EXPIRED";
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return "EXHAUSTED";
  if (c.startsAt > now) return "SCHEDULED";
  return "ACTIVE";
}

const fail = (code: string, message: string) => new HttpError(400, message, code);

/**
 * Computes the discount for a coupon on a cart. Throws a 400 with a precise reason when the coupon
 * cannot be used. `customerRedemptions` is how many non-cancelled orders this customer already
 * placed with the coupon.
 */
export function evaluateCoupon(coupon: CouponRow | null, lines: CouponLine[], customerRedemptions: number, now = new Date()) {
  if (!coupon) throw fail("COUPON_NOT_FOUND", "This coupon code is not valid.");
  const status = couponStatus(coupon, now);
  if (status === "DISABLED") throw fail("COUPON_INACTIVE", "This coupon is no longer available.");
  if (status === "SCHEDULED") throw fail("COUPON_NOT_STARTED", "This coupon is not active yet.");
  if (status === "EXPIRED") throw fail("COUPON_EXPIRED", "This coupon has expired.");
  if (status === "EXHAUSTED") throw fail("COUPON_EXHAUSTED", "This coupon has reached its usage limit.");
  if (coupon.perCustomerLimit != null && customerRedemptions >= coupon.perCustomerLimit) {
    throw fail("COUPON_CUSTOMER_LIMIT", "You have already used this coupon the maximum number of times.");
  }

  const subtotal = lines.reduce((s, l) => s + l.lineTotalPaise, 0);
  const minOrder = coupon.minOrderAmount != null ? toPaise(coupon.minOrderAmount) : 0;
  if (subtotal < minOrder) {
    throw fail("COUPON_MIN_ORDER", `Add items worth ₹${((minOrder - subtotal) / 100).toFixed(2)} more to use this coupon.`);
  }

  const productIds = new Set((coupon.products ?? []).map((p) => p.productId));
  const categoryIds = new Set((coupon.categories ?? []).map((c) => c.categoryId));
  const eligible = lines
    .filter((l) =>
      coupon.scope === "ALL" ? true : coupon.scope === "PRODUCTS" ? productIds.has(l.productId) : categoryIds.has(l.categoryId),
    )
    .reduce((s, l) => s + l.lineTotalPaise, 0);
  if (eligible <= 0) throw fail("COUPON_NOT_APPLICABLE", "This coupon does not apply to the items in your cart.");

  let discount = coupon.percentage != null ? percentOf(eligible, coupon.percentage) : toPaise(coupon.fixedAmount);
  if (coupon.maxDiscountAmount != null) discount = Math.min(discount, toPaise(coupon.maxDiscountAmount));
  discount = Math.max(0, Math.min(discount, eligible));

  return { discount, eligibleSubtotal: eligible, subtotal };
}
