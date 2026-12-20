import { prisma } from "../../../../../packages/database/src/client";
import { notifyOrderPlaced } from "./orders.events";
import { findById, findByUser } from "./orders.repository";
import { createOrderSchema } from "./orders.schema";
import type { CreateOrderDTO } from "./orders.types";
import { priceOrder } from "../pricing/pricing";
import { toRupeeString } from "../../lib/money";
import { HttpError } from "../../middleware/error.middleware";
import { reserveStock, transitionOrder, canTransition } from "./order-lifecycle";
import { createAuditLog } from "../../lib/audit";
import { evaluateCoupon } from "../coupons/coupon-engine";
import { cartLines, loadCouponForCheckout } from "../coupons/coupons.service";

// Kept for existing unit tests / callers.
export function canTransitionStatus(fromStatus: string, toStatus: string) {
  return canTransition(fromStatus, toStatus);
}

/**
 * Creates an order from the user's server-side cart.
 *  - Prices come from the database (never the client) through the pricing engine.
 *  - The cart row is locked (SELECT ... FOR UPDATE) so a double-submitted checkout cannot create
 *    two orders; the second request sees an empty cart.
 *  - Stock is reserved with conditional updates inside the same transaction (no overselling).
 */
export async function createOrderForUser(userId: string, payload: CreateOrderDTO & { paymentMethod?: string }) {
  const data = createOrderSchema.parse(payload);
  const paymentMethod = String((payload as any)?.paymentMethod ?? "RAZORPAY").toUpperCase() === "COD" ? "COD" : "RAZORPAY";

  if (paymentMethod === "RAZORPAY") {
    const { onlinePaymentsConfigured } = await import("../../config/runtime");
    if (!onlinePaymentsConfigured()) {
      throw new HttpError(503, "Online payment is not available right now. Please choose Cash on delivery.", "PAYMENTS_NOT_CONFIGURED");
    }
  }

  const order = await prisma.$transaction(
    async (tx: any) => {
      const locked: Array<{ id: string }> = await tx.$queryRaw`SELECT id FROM "Cart" WHERE "userId" = ${userId} FOR UPDATE`;
      if (!locked.length) throw new HttpError(400, "Your cart is empty.", "CART_EMPTY");

      const cart = await tx.cart.findUnique({
        where: { id: locked[0].id },
        include: { items: { include: { variant: { include: { product: true } } } } },
      });
      if (!cart?.items.length) throw new HttpError(400, "Your cart is empty.", "CART_EMPTY");

      const address = await tx.address.findFirst({ where: { id: data.addressId, userId, isDeleted: false } });
      if (!address) throw new HttpError(400, "Please choose a valid delivery address.", "INVALID_ADDRESS");

      for (const item of cart.items) {
        if (!item.variant?.product?.isActive) {
          throw new HttpError(409, `"${item.variant?.product?.name ?? "An item"}" is no longer available.`, "PRODUCT_UNAVAILABLE");
        }
      }

      // Coupon: re-validated here, under a row lock, against database prices. Whatever the
      // browser showed as a discount is ignored.
      let coupon: any = null;
      let discount = 0;
      if (data.couponCode) {
        coupon = await loadCouponForCheckout(tx, data.couponCode, true);
        const used = coupon ? await tx.couponRedemption.count({ where: { couponId: coupon.id, userId } }) : 0;
        discount = evaluateCoupon(coupon, cartLines(cart.items), used).discount;
        const claimed = await tx.coupon.updateMany({
          where: {
            id: coupon.id,
            OR: [{ usageLimit: null }, { usageLimit: { gt: coupon.usedCount } }],
          },
          data: { usedCount: { increment: 1 } },
        });
        if (claimed.count !== 1) throw new HttpError(400, "This coupon has reached its usage limit.", "COUPON_EXHAUSTED");
      }

      const pricing = priceOrder(
        cart.items.map((item: any) => ({
          variantId: item.variantId,
          productId: item.variant.product.id,
          quantity: item.quantity,
          unitPrice: item.variant.price,
        })),
        discount,
      );

      for (const item of cart.items) {
        await reserveStock(tx, item.variantId, item.quantity, item.variant.product.name);
      }

      const created = await tx.order.create({
        data: {
          userId,
          addressId: address.id,
          subtotal: toRupeeString(pricing.subtotal),
          shippingAmount: toRupeeString(pricing.shipping),
          totalAmount: toRupeeString(pricing.total),
          discountAmount: toRupeeString(pricing.discount),
          couponCode: coupon?.code ?? null,
          status: "PENDING",
          type: "PRODUCT",
          items: {
            create: pricing.lines.map((line) => ({
              productId: line.productId,
              variantId: line.variantId,
              quantity: line.quantity,
              // Price charged at purchase time is preserved on the order line.
              price: toRupeeString(line.unitPricePaise),
            })),
          },
          payment: {
            create: { status: "PENDING", amount: toRupeeString(pricing.total), provider: paymentMethod },
          },
          statusHistory: { create: { status: "PENDING", changedBy: userId, note: "Order placed; stock reserved." } },
        },
        include: { items: true, payment: true, Address: true },
      });

      if (coupon) {
        await tx.couponRedemption.create({
          data: { couponId: coupon.id, userId, orderId: created.id, discountAmount: toRupeeString(pricing.discount) },
        });
      }

      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      return created;
    },
    { timeout: 15_000 },
  );

  await createAuditLog(userId, "order_created", "Order", order.id, { total: order.totalAmount.toString(), paymentMethod }).catch(
    () => undefined,
  );
  // Online orders are confirmed (and emailed) when the payment succeeds.
  if (paymentMethod === "COD") notifyOrderPlaced(order.id);
  return order;
}

export async function getOrdersForUser(userId: string) {
  return findByUser(userId);
}

export async function getOrderById(userId: string, id: string) {
  const order = await findById(id);
  if (!order || order.userId !== userId) {
    throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  }
  return order;
}

/** Customers may cancel only while the order is still PENDING (before confirmation). */
export async function cancelUserOrder(userId: string, id: string) {
  await getOrderById(userId, id);
  await transitionOrder({
    orderId: id,
    to: "CANCELLED",
    actorId: userId,
    allowedFrom: ["PENDING"],
    note: "Cancelled by customer",
  });
  return findById(id);
}
