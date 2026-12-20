import { prisma } from "../../../../../packages/database/src/client";

/**
 * Automatic delivery assignment.
 *
 * Eligible partners: role DELIVERY, account active, marked available, and carrying fewer than
 * MAX_ACTIVE_DELIVERIES orders that are still on the road (ready for dispatch, picked up or out
 * for delivery). Among them the partner with the fewest active deliveries wins; ties go to the
 * partner who has waited longest since their last assignment (round-robin), then by id.
 *
 * All assignment decisions take one transaction-scoped Postgres advisory lock, so two orders
 * becoming ready at the same moment are assigned one after the other with up-to-date workloads,
 * and an order can never get two assignments (DeliveryAssignment.orderId is also unique).
 */

const ASSIGNMENT_LOCK = 724_001; // arbitrary constant shared by every API instance
export const MAX_ACTIVE_DELIVERIES = Number(process.env.MAX_ACTIVE_DELIVERIES ?? 8);
export const ON_ROAD_STATUSES = ["READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY"] as const;

type Tx = any;

export async function pickPartnerTx(tx: Tx, excludeIds: string[] = []): Promise<{ id: string; active: number } | null> {
  const rows: Array<{ id: string; active: bigint }> = await tx.$queryRaw`
    SELECT u.id,
           COUNT(o.id) FILTER (WHERE o.status::text IN ('READY_FOR_DISPATCH','SHIPPED','OUT_FOR_DELIVERY')) AS active,
           MAX(da."assignedAt") AS last_assigned
    FROM "User" u
    LEFT JOIN "DeliveryAssignment" da ON da."deliveryBoyId" = u.id
    LEFT JOIN "Order" o ON o.id = da."orderId"
    WHERE u.role = 'DELIVERY' AND u."isActive" = true AND u."isAvailable" = true
    GROUP BY u.id
    HAVING COUNT(o.id) FILTER (WHERE o.status::text IN ('READY_FOR_DISPATCH','SHIPPED','OUT_FOR_DELIVERY')) < ${MAX_ACTIVE_DELIVERIES}
    ORDER BY active ASC, last_assigned ASC NULLS FIRST, u.id ASC`;
  const choice = rows.find((r) => !excludeIds.includes(r.id));
  return choice ? { id: choice.id, active: Number(choice.active) } : null;
}

/** Assign one order inside the caller's transaction. Returns whether a partner was found. */
export async function autoAssignTx(tx: Tx, orderId: string, excludeIds: string[] = []) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${ASSIGNMENT_LOCK})`;

  const order = await tx.order.findUnique({ where: { id: orderId }, select: { id: true, status: true, delivery: true } });
  if (!order || order.status !== "READY_FOR_DISPATCH") return { assigned: false as const, reason: "not_ready" };
  if (order.delivery) return { assigned: true as const, partnerId: order.delivery.deliveryBoyId, existing: true };

  const partner = await pickPartnerTx(tx, excludeIds);
  if (!partner) {
    await tx.auditLog.create({ data: { action: "delivery_awaiting_assignment", entity: "Order", entityId: orderId } });
    return { assigned: false as const, reason: "no_partner_available" };
  }

  await tx.deliveryAssignment.create({ data: { orderId, deliveryBoyId: partner.id, autoAssigned: true } });
  const rider = await tx.user.findUnique({ where: { id: partner.id }, select: { name: true } });
  await tx.orderStatusHistory.create({
    data: { orderId, status: "READY_FOR_DISPATCH", note: `Assigned to delivery partner ${rider?.name ?? ""} automatically` },
  });
  await tx.notification.create({
    data: { userId: partner.id, title: "New delivery assigned", message: `Order #${orderId.slice(-8).toUpperCase()} is ready for pickup.` },
  });
  // Fire FCM push (outside tx – best effort)
  setTimeout(async () => {
    try {
      const { notifyDeliveryAssignedPush } = await import("../notifications/notifications.service");
      notifyDeliveryAssignedPush(partner.id, orderId);
    } catch { /* non-critical */ }
  }, 100);
  await tx.auditLog.create({
    data: { action: "delivery_auto_assigned", entity: "DeliveryAssignment", entityId: orderId, metadata: { partnerId: partner.id, activeBefore: partner.active } },
  });
  return { assigned: true as const, partnerId: partner.id };
}

/**
 * Offer every order still awaiting assignment (oldest first) to available partners.
 * Called when a partner comes on duty, when an admin re-activates one, and by the worker.
 */
export async function assignWaitingOrders(limit = 50) {
  const waiting = await prisma.order.findMany({
    where: { status: "READY_FOR_DISPATCH", delivery: null },
    orderBy: { updatedAt: "asc" },
    select: { id: true },
    take: limit,
  });
  let assigned = 0;
  for (const { id } of waiting) {
    const res = await prisma.$transaction((tx: Tx) => autoAssignTx(tx, id));
    if (res.assigned) assigned += 1;
    else if (res.reason === "no_partner_available") break; // nobody left; stop early
  }
  return { waiting: waiting.length, assigned };
}

/**
 * Hand back a partner's not-yet-picked-up orders (used when a partner is deactivated or declines)
 * and offer them to other partners.
 */
export async function releaseUnpickedAssignments(partnerId: string, orderIds?: string[]) {
  const rows = await prisma.deliveryAssignment.findMany({
    where: {
      deliveryBoyId: partnerId,
      ...(orderIds ? { orderId: { in: orderIds } } : {}),
      order: { status: { in: ["CONFIRMED", "PACKED", "READY_FOR_DISPATCH"] } },
    },
    select: { orderId: true },
  });
  for (const { orderId } of rows) {
    await prisma.$transaction(async (tx: Tx) => {
      await tx.deliveryAssignment.deleteMany({ where: { orderId, deliveryBoyId: partnerId } });
      await tx.orderStatusHistory.create({
        data: { orderId, status: (await tx.order.findUnique({ where: { id: orderId } })).status, note: "Released by delivery partner; reassigning" },
      });
      await autoAssignTx(tx, orderId, [partnerId]);
    });
  }
  return rows.length;
}
