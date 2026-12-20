import { prisma } from "../../../../../packages/database/src/client";
import { HttpError } from "../../middleware/error.middleware";
import { createAuditLog } from "../../lib/audit";
import { toPaise, toRupeeString, toRupees } from "../../lib/money";
import { couponStatus, evaluateCoupon, normaliseCode, type CouponLine } from "./coupon-engine";
import { createCouponSchema, updateCouponSchema, type CouponInput } from "./coupons.schema";

const couponInclude = {
  products: { select: { productId: true, product: { select: { id: true, name: true } } } },
  categories: { select: { categoryId: true, category: { select: { id: true, name: true } } } },
} as const;

function present(c: any) {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    description: c.description,
    discountType: c.percentage != null ? "PERCENTAGE" : "FIXED",
    value: c.percentage != null ? c.percentage : Number(c.fixedAmount),
    minOrderAmount: c.minOrderAmount != null ? Number(c.minOrderAmount) : null,
    maxDiscountAmount: c.maxDiscountAmount != null ? Number(c.maxDiscountAmount) : null,
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    usageLimit: c.usageLimit,
    perCustomerLimit: c.perCustomerLimit,
    usedCount: c.usedCount,
    isActive: c.isActive,
    status: couponStatus(c),
    scope: c.scope,
    products: (c.products ?? []).map((p: any) => p.product),
    categories: (c.categories ?? []).map((x: any) => x.category),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

function toData(d: CouponInput) {
  return {
    code: d.code,
    name: d.name,
    description: d.description ?? null,
    percentage: d.discountType === "PERCENTAGE" ? Math.round(d.value) : null,
    fixedAmount: d.discountType === "FIXED" ? toRupeeString(toPaise(d.value)) : null,
    minOrderAmount: d.minOrderAmount != null ? toRupeeString(toPaise(d.minOrderAmount)) : null,
    // A cap only makes sense for percentage discounts.
    maxDiscountAmount: d.discountType === "PERCENTAGE" && d.maxDiscountAmount != null ? toRupeeString(toPaise(d.maxDiscountAmount)) : null,
    startsAt: d.startsAt,
    expiresAt: d.expiresAt,
    usageLimit: d.usageLimit ?? null,
    perCustomerLimit: d.perCustomerLimit ?? null,
    isActive: d.isActive ?? true,
    scope: d.scope,
  };
}

async function assertTargetsExist(d: CouponInput) {
  if (d.scope === "PRODUCTS") {
    const n = await prisma.product.count({ where: { id: { in: d.productIds ?? [] } } });
    if (n !== new Set(d.productIds).size) throw new HttpError(400, "Some selected products do not exist.", "VALIDATION_ERROR");
  }
  if (d.scope === "CATEGORIES") {
    const n = await prisma.category.count({ where: { id: { in: d.categoryIds ?? [] } } });
    if (n !== new Set(d.categoryIds).size) throw new HttpError(400, "Some selected categories do not exist.", "VALIDATION_ERROR");
  }
}

function targets(d: CouponInput) {
  return {
    products: d.scope === "PRODUCTS" ? { create: [...new Set(d.productIds)].map((productId) => ({ productId })) } : undefined,
    categories: d.scope === "CATEGORIES" ? { create: [...new Set(d.categoryIds)].map((categoryId) => ({ categoryId })) } : undefined,
  };
}

// ------------------------------------------------------------------ admin

export async function listCoupons(filters: { status?: string; q?: string }) {
  const q = String(filters.q ?? "").trim();
  const rows = await prisma.coupon.findMany({
    where: q ? { OR: [{ code: { contains: q.toUpperCase() } }, { name: { contains: q, mode: "insensitive" } }] } : {},
    include: couponInclude,
    orderBy: { createdAt: "desc" },
  });
  const list = rows.map(present);
  const status = String(filters.status ?? "").toUpperCase();
  return status && status !== "ALL" ? list.filter((c) => c.status === status) : list;
}

export async function getCoupon(id: string) {
  const c = await prisma.coupon.findUnique({ where: { id }, include: couponInclude });
  if (!c) throw new HttpError(404, "Coupon not found.", "NOT_FOUND");
  const [redemptions, discountGiven] = await Promise.all([
    prisma.couponRedemption.findMany({
      where: { couponId: id },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { id: true, name: true, email: true } }, order: { select: { id: true, status: true, totalAmount: true } } },
    }),
    prisma.couponRedemption.aggregate({ where: { couponId: id }, _sum: { discountAmount: true } }),
  ]);
  return { ...present(c), redemptions, totalDiscountGiven: Number(discountGiven._sum.discountAmount ?? 0) };
}

export async function createCoupon(adminId: string, body: unknown) {
  const d = createCouponSchema.parse(body);
  await assertTargetsExist(d);
  if (await prisma.coupon.findUnique({ where: { code: d.code } })) {
    throw new HttpError(409, "A coupon with this code already exists.", "COUPON_CODE_TAKEN");
  }
  const c = await prisma.coupon.create({ data: { ...toData(d), ...targets(d) }, include: couponInclude });
  await createAuditLog(adminId, "coupon_created", "Coupon", c.id, { code: c.code });
  return present(c);
}

export async function updateCoupon(adminId: string, id: string, body: unknown) {
  const d = updateCouponSchema.parse(body);
  await assertTargetsExist(d);
  const existing = await prisma.coupon.findUnique({ where: { id } });
  if (!existing) throw new HttpError(404, "Coupon not found.", "NOT_FOUND");
  if (d.code !== existing.code && (await prisma.coupon.findUnique({ where: { code: d.code } }))) {
    throw new HttpError(409, "A coupon with this code already exists.", "COUPON_CODE_TAKEN");
  }
  const c = await prisma.$transaction(async (tx: any) => {
    await tx.couponProduct.deleteMany({ where: { couponId: id } });
    await tx.couponCategory.deleteMany({ where: { couponId: id } });
    return tx.coupon.update({ where: { id }, data: { ...toData(d), ...targets(d) }, include: couponInclude });
  });
  await createAuditLog(adminId, "coupon_updated", "Coupon", id, { code: c.code });
  return present(c);
}

export async function setCouponActive(adminId: string, id: string, isActive: boolean) {
  const res = await prisma.coupon.updateMany({ where: { id }, data: { isActive: Boolean(isActive) } });
  if (!res.count) throw new HttpError(404, "Coupon not found.", "NOT_FOUND");
  await createAuditLog(adminId, isActive ? "coupon_activated" : "coupon_deactivated", "Coupon", id);
  return getCoupon(id);
}

/** Deletes an unused coupon. A coupon on live orders must be deactivated instead (keeps history). */
export async function deleteCoupon(adminId: string, id: string) {
  const used = await prisma.couponRedemption.count({ where: { couponId: id } });
  if (used > 0) {
    throw new HttpError(409, "This coupon is used by existing orders. Deactivate it instead of deleting.", "COUPON_IN_USE");
  }
  const res = await prisma.coupon.deleteMany({ where: { id } });
  if (!res.count) throw new HttpError(404, "Coupon not found.", "NOT_FOUND");
  await createAuditLog(adminId, "coupon_deleted", "Coupon", id);
  return { id };
}

// ------------------------------------------------------------------ customer

export async function loadCouponForCheckout(db: any, code: string, lock = false) {
  const normalised = normaliseCode(code);
  if (!normalised) return null;
  if (lock) {
    // Serialises concurrent checkouts with the same coupon so usage limits hold exactly.
    await db.$queryRaw`SELECT id FROM "Coupon" WHERE code = ${normalised} FOR UPDATE`;
  }
  return db.coupon.findUnique({
    where: { code: normalised },
    include: { products: { select: { productId: true } }, categories: { select: { categoryId: true } } },
  });
}

export function cartLines(items: any[]): CouponLine[] {
  return items.map((item) => ({
    productId: item.variant.product.id,
    categoryId: item.variant.product.categoryId,
    lineTotalPaise: toPaise(item.variant.price) * item.quantity,
  }));
}

/** Cart preview: what would this coupon take off the current server-side cart? Changes nothing. */
export async function previewCoupon(userId: string, code: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    include: { items: { include: { variant: { include: { product: true } } } } },
  });
  if (!cart?.items.length) throw new HttpError(400, "Your cart is empty.", "CART_EMPTY");
  const coupon = await loadCouponForCheckout(prisma, code);
  const used = coupon ? await prisma.couponRedemption.count({ where: { couponId: coupon.id, userId } }) : 0;
  const result = evaluateCoupon(coupon as any, cartLines(cart.items), used);
  return {
    code: coupon!.code,
    name: coupon!.name,
    description: coupon!.description,
    discount: toRupees(result.discount),
    subtotal: toRupees(result.subtotal),
  };
}
