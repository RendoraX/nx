import { prisma } from "../../../../../packages/database/src/client";
import { createAuditLog } from "../../lib/audit";
import { HttpError } from "../../middleware/error.middleware";
import { canTransition, transitionOrder, type OrderStatus } from "../orders/order-lifecycle";

export function canTransitionStatus(fromStatus: string, toStatus: string) {
  return canTransition(fromStatus, toStatus);
}

const STATUSES: OrderStatus[] = ["PENDING", "CONFIRMED", "PACKED", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];


export async function updateAdminOrderStatus(adminId: string, orderId: string, rawStatus: string, note?: string) {
  const status = String(rawStatus ?? "").toUpperCase() as OrderStatus;
  if (!STATUSES.includes(status)) throw new HttpError(400, "Unknown order status.", "INVALID_STATUS");
  // Pickup/delivery are normally recorded by the partner; an admin override needs an assigned partner.
  if (["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"].includes(status)) {
    const assigned = await prisma.deliveryAssignment.findUnique({ where: { orderId } });
    if (!assigned) throw new HttpError(409, "Assign a delivery partner first.", "NO_PARTNER_ASSIGNED");
  }

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { payment: true } });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");

  // An online order may only be confirmed by a verified payment, never manually.
  if (status === "CONFIRMED" && order.payment?.provider === "RAZORPAY" && order.payment.status !== "SUCCESS") {
    throw new HttpError(409, "This online order has not been paid yet.", "PAYMENT_NOT_CAPTURED");
  }

  const LABEL: Record<string, string> = {
    PENDING: "pending", CONFIRMED: "confirmed", PACKED: "processing", READY_FOR_DISPATCH: "ready for dispatch",
    SHIPPED: "picked up", OUT_FOR_DELIVERY: "out for delivery", DELIVERED: "delivered", CANCELLED: "cancelled",
  };
  const updated = await transitionOrder({ orderId, to: status, actorId: adminId, note: note ?? `Marked ${LABEL[status] ?? status} by admin` });
  await createAuditLog(adminId, "admin_updated_order_status", "Order", orderId, { from: updated.previousStatus, to: status });

  const needsRefund = status === "CANCELLED" && order.payment?.provider === "RAZORPAY" && order.payment.status === "SUCCESS";
  return { ...updated, needsRefund };
}
