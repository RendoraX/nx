import { prisma } from "../../../../../packages/database/src/client";
import { notifyOrderPlaced, notifyOrderStatus } from "./orders.events";
import { HttpError } from "../../middleware/error.middleware";

/**
 * Single source of truth for order status changes and their inventory/payment side effects.
 *
 * Inventory model:
 *   Inventory.stock    = units available to sell
 *   Inventory.reserved = units held by orders that have not left the warehouse yet
 *
 *   order created (PENDING)      stock -= q, reserved += q   (conditional on stock >= q)
 *   order leaves warehouse       reserved -= q                (SHIPPED: goods are gone)
 *   order cancelled pre-dispatch stock += q, reserved -= q
 *
 * Every status change is a compare-and-set (`WHERE status = <from>`), so two concurrent actions
 * (e.g. a webhook and a user cancel) can never both apply, and stock is never released twice.
 */

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PACKED"
  | "READY_FOR_DISPATCH"
  | "SHIPPED"
  | "OUT_FOR_DELIVERY"
  | "ARRIVED"
  | "DELIVERED"
  | "CANCELLED";

export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  // CONFIRMED → PACKED ("Processing") → READY_FOR_DISPATCH (auto-assigned to a partner) →
  // SHIPPED (picked up by the partner) → OUT_FOR_DELIVERY → DELIVERED
  CONFIRMED: ["PACKED", "READY_FOR_DISPATCH", "CANCELLED"],
  PACKED: ["READY_FOR_DISPATCH", "CANCELLED"],
  READY_FOR_DISPATCH: ["SHIPPED", "PACKED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY"],
  // Failed delivery attempt returns the parcel to SHIPPED (with the rider) for a re-attempt.
  OUT_FOR_DELIVERY: ["ARRIVED", "DELIVERED", "SHIPPED"],
  ARRIVED: ["DELIVERED", "SHIPPED"],
  DELIVERED: [],
  CANCELLED: [],
};

export function canTransition(from: string, to: string): boolean {
  return (ORDER_TRANSITIONS[from as OrderStatus] ?? []).includes(to as OrderStatus);
}

type Tx = any;

export async function reserveStock(tx: Tx, variantId: string, quantity: number, label = "item") {
  const res = await tx.inventory.updateMany({
    where: { variantId, stock: { gte: quantity } },
    data: { stock: { decrement: quantity }, reserved: { increment: quantity } },
  });
  if (res.count !== 1) {
    throw new HttpError(409, `Insufficient stock for "${label}".`, "INSUFFICIENT_STOCK");
  }
}

async function releaseStock(tx: Tx, variantId: string, quantity: number) {
  const res = await tx.inventory.updateMany({
    where: { variantId, reserved: { gte: quantity } },
    data: { stock: { increment: quantity }, reserved: { decrement: quantity } },
  });
  if (res.count !== 1) throw new Error(`Inventory inconsistency releasing variant ${variantId}`);
}

async function commitStock(tx: Tx, variantId: string, quantity: number) {
  const res = await tx.inventory.updateMany({
    where: { variantId, reserved: { gte: quantity } },
    data: { reserved: { decrement: quantity } },
  });
  if (res.count !== 1) throw new Error(`Inventory inconsistency committing variant ${variantId}`);
}

const LEFT_WAREHOUSE: OrderStatus[] = ["SHIPPED", "OUT_FOR_DELIVERY", "ARRIVED", "DELIVERED"];

export interface TransitionInput {
  orderId: string;
  to: OrderStatus;
  actorId?: string | null;
  note?: string;
  /** Only apply if the order is currently in one of these statuses. */
  allowedFrom?: OrderStatus[];
}

/** Apply a status change inside an existing transaction. */
export async function transitionOrderTx(tx: Tx, input: TransitionInput) {
  const order = await tx.order.findUnique({
    where: { id: input.orderId },
    include: { items: true, payment: true },
  });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");

  const from = order.status as OrderStatus;
  if (input.allowedFrom && !input.allowedFrom.includes(from)) {
    throw new HttpError(409, `Order is ${from}; this action is not allowed now.`, "INVALID_TRANSITION");
  }
  if (!canTransition(from, input.to)) {
    throw new HttpError(409, `Cannot change order from ${from} to ${input.to}.`, "INVALID_TRANSITION");
  }

  // Compare-and-set on the current status.
  const updated = await tx.order.updateMany({ where: { id: order.id, status: from }, data: { status: input.to } });
  if (updated.count !== 1) {
    throw new HttpError(409, "Order was changed by another action. Please refresh.", "CONCURRENT_UPDATE");
  }

  // Inventory effects.
  const wasInWarehouse = !LEFT_WAREHOUSE.includes(from);
  if (input.to === "CANCELLED" && wasInWarehouse) {
    for (const item of order.items) await releaseStock(tx, item.variantId, item.quantity);
  }
  if (input.to === "SHIPPED" && wasInWarehouse) {
    for (const item of order.items) await commitStock(tx, item.variantId, item.quantity);
  }

  // Coupon effects: a cancelled order gives its coupon use back.
  if (input.to === "CANCELLED") {
    const redemption = await tx.couponRedemption.findUnique({ where: { orderId: order.id } });
    if (redemption) {
      await tx.couponRedemption.delete({ where: { id: redemption.id } });
      await tx.coupon.updateMany({
        where: { id: redemption.couponId, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }
  }

  // Payment effects.
  if (order.payment) {
    if (input.to === "CANCELLED" && order.payment.status === "PENDING") {
      await tx.payment.updateMany({ where: { id: order.payment.id, status: "PENDING" }, data: { status: "FAILED" } });
    }
    if (input.to === "DELIVERED" && order.payment.provider === "COD" && order.payment.status === "PENDING") {
      // Cash collected on delivery.
      await tx.payment.updateMany({ where: { id: order.payment.id, status: "PENDING" }, data: { status: "SUCCESS" } });
    }
  }

  await tx.orderStatusHistory.create({
    data: {
      orderId: order.id,
      status: input.to,
      changedBy: input.actorId ?? null,
      note: input.note?.slice(0, 500) ?? `Order status updated to ${input.to}`,
    },
  });

  // Delivery effects: an order that becomes ready for dispatch is offered to the least-busy
  // available partner. If nobody is available it stays "awaiting assignment".
  let assignment: { assigned: boolean; partnerId?: string } | undefined;
  if (input.to === "READY_FOR_DISPATCH") {
    const { autoAssignTx } = await import("../delivery/assignment");
    assignment = await autoAssignTx(tx, order.id);
  }

  // Customer emails go out after commit (they re-check the status first, so a rollback sends nothing).
  notifyOrderStatus(order.id, input.to);

  // FCM push notifications – best effort, never break the transaction.
  setTimeout(async () => {
    try {
      const notif = await import("../notifications/notifications.service");
      switch (input.to) {
        case "CONFIRMED":    notif.notifyOrderConfirmedPush(order.userId, order.id); break;
        case "SHIPPED":      notif.notifyOrderDispatchedPush(order.userId, order.id); break;
        case "OUT_FOR_DELIVERY": notif.notifyOutForDeliveryPush(order.userId, order.id); break;
        case "DELIVERED":    notif.notifyDeliveryCompletedPush(order.userId, order.id); break;
        case "CANCELLED":    notif.notifyOrderCancelledPush(order.userId, order.id); break;
      }
    } catch { /* non-critical */ }
  }, 50);
  if (input.to === "CONFIRMED" && from === "PENDING" && order.payment?.provider !== "COD") {
    notifyOrderPlaced(order.id, "CONFIRMED");
  }

  return { ...order, status: input.to, previousStatus: from, assignment };
}

export async function transitionOrder(input: TransitionInput) {
  return prisma.$transaction((tx: Tx) => transitionOrderTx(tx, input));
}
