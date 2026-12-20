import { prisma } from "../../../../../packages/database/src/client";
import { createAuditLog } from "../../lib/audit";
import { HttpError } from "../../middleware/error.middleware";
import { transitionOrderTx } from "../orders/order-lifecycle";
import { assignWaitingOrders, MAX_ACTIVE_DELIVERIES, releaseUnpickedAssignments } from "./assignment";
import { generateOtp, verifyOtp } from "../../lib/otp";
import { notifyDeliveryPartnerArrivedPush, notifyDeliveryCompletedPush, notifyAdminsPush } from "../notifications/notifications.service";

/**
 * Delivery personnel only ever see orders assigned to them, and only the information needed to
 * deliver: name, phone, address, item names/quantities and the cash amount to collect for COD.
 * No email, no payment identifiers, no other customers.
 */
const deliveryOrderSelect = {
  id: true,
  status: true,
  type: true,
  kitName: true,
  createdAt: true,
  totalAmount: true,
  Address: { select: { fullName: true, phone: true, line1: true, line2: true, postalCode: true } },
  items: {
    select: {
      quantity: true,
      variant: { select: { size: true, product: { select: { name: true } } } },
    },
  },
  payment: { select: { provider: true, status: true } },
} as const;

function shape(assignment: any) {
  const order = assignment.order;
  const cod = order.payment?.provider === "COD" && order.payment?.status === "PENDING";
  const { payment, totalAmount, ...rest } = order;
  return {
    id: assignment.id,
    orderId: assignment.orderId,
    assignedAt: assignment.assignedAt,
    acceptedAt: assignment.acceptedAt,
    pickedAt: assignment.pickedAt,
    deliveredAt: assignment.deliveredAt,
    order: {
      ...rest,
      paymentMode: payment?.provider ?? null,
      // Cash to collect at the door (only for unpaid COD orders).
      collectAmount: cod ? totalAmount : "0",
    },
  };
}

async function loadOwnedAssignment(deliveryUserId: string, orderId: string) {
  const assignment = await prisma.deliveryAssignment.findUnique({ where: { orderId } });
  // Same response for "doesn't exist" and "not yours": no probing of other riders' orders.
  if (!assignment || assignment.deliveryBoyId !== deliveryUserId) {
    throw new HttpError(404, "Delivery not found.", "DELIVERY_NOT_FOUND");
  }
  return assignment;
}

export type DeliveryScope = "requests" | "active" | "completed" | "cancelled" | "history" | "all";

const OPEN = ["CONFIRMED", "PACKED", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY"];

function scopeWhere(scope: DeliveryScope) {
  switch (scope) {
    case "requests": // assigned to me, not yet acknowledged, not picked up
      return { acceptedAt: null, order: { status: { in: ["CONFIRMED", "PACKED", "READY_FOR_DISPATCH"] } } };
    case "active":
      return { order: { status: { in: OPEN } } };
    case "completed":
      return { order: { status: "DELIVERED" } };
    case "cancelled":
      return { order: { status: "CANCELLED" } };
    case "history":
      return { order: { status: { in: ["DELIVERED", "CANCELLED"] } } };
    default:
      return {};
  }
}

export async function listAssignedDeliveries(deliveryUserId: string, scope: DeliveryScope = "all") {
  const rows = await prisma.deliveryAssignment.findMany({
    where: { deliveryBoyId: deliveryUserId, ...(scopeWhere(scope) as any) },
    orderBy: { assignedAt: "desc" },
    take: 200,
    include: { order: { select: deliveryOrderSelect } },
  });
  return rows.map(shape);
}

export async function getDeliveryDetail(deliveryUserId: string, orderId: string) {
  await loadOwnedAssignment(deliveryUserId, orderId);
  const row = await prisma.deliveryAssignment.findUnique({
    where: { orderId },
    include: { order: { select: { ...deliveryOrderSelect, statusHistory: { select: { status: true, note: true, createdAt: true }, orderBy: { createdAt: "asc" } } } } },
  });
  return shape(row);
}

export async function acceptDeliveryAssignment(deliveryUserId: string, orderId: string) {
  const assignment = await loadOwnedAssignment(deliveryUserId, orderId);
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (!order || !["CONFIRMED", "PACKED", "READY_FOR_DISPATCH"].includes(order.status)) {
    throw new HttpError(409, "This order cannot be accepted now.", "INVALID_TRANSITION");
  }
  const updated = await prisma.deliveryAssignment.update({
    where: { id: assignment.id },
    data: { acceptedAt: assignment.acceptedAt ?? new Date() },
  });
  await createAuditLog(deliveryUserId, "delivery_accepted", "DeliveryAssignment", assignment.id, { orderId });
  return { assignment: updated, orderStatus: order.status };
}

/** Partner declines a delivery before pickup: it is offered to the next eligible partner. */
export async function declineDeliveryAssignment(deliveryUserId: string, orderId: string, reason?: string) {
  await loadOwnedAssignment(deliveryUserId, orderId);
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
  if (!order || !["CONFIRMED", "PACKED", "READY_FOR_DISPATCH"].includes(order.status)) {
    throw new HttpError(409, "Orders that are already picked up cannot be declined.", "INVALID_TRANSITION");
  }
  await releaseUnpickedAssignments(deliveryUserId, [orderId]);
  await createAuditLog(deliveryUserId, "delivery_declined", "Order", orderId, { reason: String(reason ?? "").slice(0, 200) });
  const now = await prisma.deliveryAssignment.findUnique({ where: { orderId }, select: { deliveryBoyId: true } });
  return { declined: true, reassigned: Boolean(now) };
}

async function step(deliveryUserId: string, orderId: string, to: "SHIPPED" | "OUT_FOR_DELIVERY" | "DELIVERED", allowedFrom: any[], action: string, extra?: (tx: any, assignmentId: string) => Promise<void>, note?: string) {
  const assignment = await loadOwnedAssignment(deliveryUserId, orderId);
  await prisma.$transaction(async (tx: any) => {
    await transitionOrderTx(tx, { orderId, to, actorId: deliveryUserId, allowedFrom, note });
    if (extra) await extra(tx, assignment.id);
  });
  await createAuditLog(deliveryUserId, action, "DeliveryAssignment", assignment.id, { orderId });
  return { assignment: await prisma.deliveryAssignment.findUnique({ where: { id: assignment.id } }), orderStatus: to };
}

export const markPickedUp = (uid: string, orderId: string) =>
  step(uid, orderId, "SHIPPED", ["READY_FOR_DISPATCH"], "delivery_picked_up", async (tx, id) => {
    const a = await tx.deliveryAssignment.findUnique({ where: { id } });
    await tx.deliveryAssignment.update({ where: { id }, data: { pickedAt: new Date(), acceptedAt: a?.acceptedAt ?? new Date() } });
  }, "Picked up by delivery partner");

export const markOutForDelivery = (uid: string, orderId: string) =>
  step(uid, orderId, "OUT_FOR_DELIVERY", ["SHIPPED"], "delivery_out_for_delivery", undefined, "Out for delivery");

export const markDelivered = (uid: string, orderId: string, note?: string) =>
  step(uid, orderId, "DELIVERED", ["OUT_FOR_DELIVERY"], "delivery_delivered", async (tx, id) => {
    await tx.deliveryAssignment.update({ where: { id }, data: { deliveredAt: new Date() } });
  }, note ? `Delivered: ${note}` : "Delivered");

export const FAILED_REASONS = ["CUSTOMER_UNAVAILABLE", "WRONG_ADDRESS", "CUSTOMER_REFUSED", "PAYMENT_NOT_READY", "OTHER"] as const;

/** Failed attempt: parcel stays with the rider (SHIPPED) for a re-attempt; reason recorded. */
export async function markFailedAttempt(uid: string, orderId: string, reason: string, note?: string) {
  if (!FAILED_REASONS.includes(reason as any)) throw new HttpError(400, "Choose a valid failure reason.", "VALIDATION_ERROR");
  const text = `Delivery attempt failed: ${reason}${note ? ` – ${String(note).slice(0, 300)}` : ""}`;
  return step(uid, orderId, "SHIPPED", ["OUT_FOR_DELIVERY"], "delivery_failed", undefined, text);
}

/**
 * Admin manual assignment / reassignment. Allowed until the parcel is picked up; after that the
 * parcel is physically with the current partner.
 */
export async function assignDeliveryToOrder(adminId: string, orderId: string, deliveryUserId: string) {
  if (!deliveryUserId) throw new HttpError(400, "deliveryBoyId is required.", "VALIDATION_ERROR");
  const [rider, order] = await Promise.all([
    prisma.user.findUnique({ where: { id: deliveryUserId }, select: { id: true, role: true, isActive: true, name: true } }),
    prisma.order.findUnique({ where: { id: orderId }, select: { id: true, status: true, delivery: true } }),
  ]);
  if (!rider || rider.role !== "DELIVERY") throw new HttpError(400, "Selected user is not a delivery partner.", "INVALID_RIDER");
  if (!rider.isActive) throw new HttpError(400, "This delivery partner is deactivated.", "RIDER_INACTIVE");
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  if (!["CONFIRMED", "PACKED", "READY_FOR_DISPATCH"].includes(order.status)) {
    throw new HttpError(409, "Orders can be (re)assigned only after confirmation and before pickup.", "INVALID_TRANSITION");
  }
  const previous = order.delivery?.deliveryBoyId ?? null;
  const assignment = await prisma.$transaction(async (tx: any) => {
    const a = await tx.deliveryAssignment.upsert({
      where: { orderId },
      update: { deliveryBoyId: deliveryUserId, assignedAt: new Date(), acceptedAt: null, autoAssigned: false },
      create: { orderId, deliveryBoyId: deliveryUserId, autoAssigned: false },
    });
    await tx.orderStatusHistory.create({
      data: {
        orderId,
        status: order.status,
        changedBy: adminId,
        note: previous && previous !== deliveryUserId ? `Reassigned to ${rider.name} by admin` : `Assigned to ${rider.name} by admin`,
      },
    });
    await tx.notification.create({
      data: { userId: deliveryUserId, title: "New delivery assigned", message: `Order #${orderId.slice(-8).toUpperCase()} was assigned to you.` },
    });
    return a;
  });
  await createAuditLog(adminId, previous ? "delivery_reassigned" : "delivery_assigned", "DeliveryAssignment", assignment.id, {
    orderId,
    deliveryUserId,
    previous,
  });
  return assignment;
}

export async function listDeliveryPersonnel() {
  return prisma.user.findMany({
    where: { role: "DELIVERY", isActive: true },
    select: { id: true, name: true, phone: true, email: true, isAvailable: true },
    orderBy: { name: "asc" },
  });
}

// ------------------------------------------------------------------ partner self-service

async function partnerCounts(partnerId: string) {
  const grouped = await prisma.order.groupBy({
    by: ["status"],
    where: { delivery: { deliveryBoyId: partnerId } },
    _count: { _all: true },
  });
  const by = Object.fromEntries(grouped.map((g: any) => [g.status, g._count._all]));
  const requests = await prisma.deliveryAssignment.count({
    where: { deliveryBoyId: partnerId, ...(scopeWhere("requests") as any) },
  });
  const active = OPEN.reduce((n, st) => n + (by[st] ?? 0), 0);
  return { requests, active, completed: by.DELIVERED ?? 0, cancelled: by.CANCELLED ?? 0, total: Object.values(by).reduce((a: any, b: any) => a + b, 0) as number };
}

export async function getPartnerProfile(partnerId: string) {
  const user = await prisma.user.findUnique({
    where: { id: partnerId },
    select: { id: true, name: true, email: true, phone: true, isAvailable: true, isActive: true, createdAt: true },
  });
  if (!user) throw new HttpError(404, "Not found.", "NOT_FOUND");
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const deliveredToday = await prisma.deliveryAssignment.count({ where: { deliveryBoyId: partnerId, deliveredAt: { gte: startOfDay } } });
  return { ...user, counts: { ...(await partnerCounts(partnerId)), deliveredToday }, maxActiveDeliveries: MAX_ACTIVE_DELIVERIES };
}

export async function setAvailability(partnerId: string, isAvailable: boolean) {
  await prisma.user.update({ where: { id: partnerId }, data: { isAvailable: Boolean(isAvailable) } });
  await createAuditLog(partnerId, isAvailable ? "partner_on_duty" : "partner_off_duty", "User", partnerId);
  // Coming on duty picks up any orders that were waiting for a partner.
  const result = isAvailable ? await assignWaitingOrders() : { waiting: 0, assigned: 0 };
  return { isAvailable: Boolean(isAvailable), newlyAssigned: result.assigned };
}

// ------------------------------------------------------------------ admin partner management

export async function listPartners(filters: { q?: string; status?: string }) {
  const q = String(filters.q ?? "").trim();
  const users = await prisma.user.findMany({
    where: {
      role: "DELIVERY",
      ...(filters.status === "active" ? { isActive: true } : filters.status === "inactive" ? { isActive: false } : {}),
      ...(filters.status === "available" ? { isActive: true, isAvailable: true } : {}),
      ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }] } : {}),
    },
    select: { id: true, name: true, email: true, phone: true, isActive: true, isAvailable: true, createdAt: true },
    orderBy: { name: "asc" },
  });
  return Promise.all(users.map(async (u) => ({ ...u, counts: await partnerCounts(u.id) })));
}

export async function getPartnerForAdmin(partnerId: string) {
  const user = await prisma.user.findFirst({
    where: { id: partnerId, role: "DELIVERY" },
    select: { id: true, name: true, email: true, phone: true, isActive: true, isAvailable: true, createdAt: true },
  });
  if (!user) throw new HttpError(404, "Delivery partner not found.", "NOT_FOUND");
  const assignments = await prisma.deliveryAssignment.findMany({
    where: { deliveryBoyId: partnerId },
    orderBy: { assignedAt: "desc" },
    take: 200,
    include: {
      order: {
        select: {
          id: true, status: true, totalAmount: true, createdAt: true, updatedAt: true,
          Address: { select: { fullName: true, line1: true, postalCode: true, phone: true } },
          payment: { select: { provider: true, status: true } },
        },
      },
    },
  });
  return { ...user, counts: await partnerCounts(partnerId), assignments };
}

/** Turn an existing (verified, non-admin) account into a delivery partner — no duplicate accounts. */
export async function promoteToPartner(adminId: string, email: string) {
  const user = await prisma.user.findUnique({ where: { email: String(email ?? "").trim().toLowerCase() } });
  if (!user) throw new HttpError(404, "No account with this email. Ask the partner to register first.", "NOT_FOUND");
  if (user.role === "DELIVERY") throw new HttpError(409, "This account is already a delivery partner.", "ALREADY_PARTNER");
  if (user.role !== "USER") throw new HttpError(400, "Admin accounts cannot be delivery partners.", "INVALID_ROLE");
  if (!user.isVerified) throw new HttpError(400, "The account's email is not verified yet.", "NOT_VERIFIED");
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { role: "DELIVERY", isActive: true, isAvailable: false } }),
    // Existing sessions carry the old role context in the UI; make them sign in again.
    prisma.session.updateMany({ where: { userId: user.id }, data: { revoked: true } }),
  ]);
  await createAuditLog(adminId, "partner_added", "User", user.id);
  return getPartnerForAdmin(user.id);
}

export async function setPartnerActive(adminId: string, partnerId: string, isActive: boolean) {
  const res = await prisma.user.updateMany({
    where: { id: partnerId, role: "DELIVERY" },
    data: isActive ? { isActive: true } : { isActive: false, isAvailable: false },
  });
  if (!res.count) throw new HttpError(404, "Delivery partner not found.", "NOT_FOUND");
  let released = 0;
  if (!isActive) {
    await prisma.session.updateMany({ where: { userId: partnerId }, data: { revoked: true } });
    released = await releaseUnpickedAssignments(partnerId);
  }
  await createAuditLog(adminId, isActive ? "partner_activated" : "partner_deactivated", "User", partnerId, { released });
  return { ...(await getPartnerForAdmin(partnerId)), releasedOrders: released };
}

// ─── OTP verification & arrival ───────────────────────────────────────────────

/**
 * Delivery partner taps "I've Reached the Location".
 * Transitions order to ARRIVED, records arrivedAt, and fires customer push notification.
 */
export async function markArrived(deliveryUserId: string, orderId: string) {
  const assignment = await loadOwnedAssignment(deliveryUserId, orderId);
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true, userId: true } });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  if (!["OUT_FOR_DELIVERY"].includes(order.status)) {
    throw new HttpError(409, `Order is ${order.status}; mark it out for delivery first.`, "INVALID_TRANSITION");
  }

  await prisma.$transaction(async (tx: any) => {
    const { transitionOrderTx } = await import("../orders/order-lifecycle");
    await transitionOrderTx(tx, {
      orderId,
      to: "ARRIVED" as any,
      actorId: deliveryUserId,
      allowedFrom: ["OUT_FOR_DELIVERY"] as any,
      note: "Delivery partner arrived at customer location",
    });
    await tx.deliveryAssignment.update({
      where: { id: assignment.id },
      data: { arrivedAt: new Date() },
    });
  });

  await createAuditLog(deliveryUserId, "delivery_arrived", "DeliveryAssignment", assignment.id, { orderId });

  // Notify customer (without exposing OTP in the notification text)
  notifyDeliveryPartnerArrivedPush(order.userId, orderId);

  return { arrived: true, orderId };
}

/**
 * Request (or resend) an OTP for delivery verification.
 * Returns the plain-text OTP so the caller can deliver it to the CUSTOMER ONLY.
 * This endpoint must ONLY be accessible to the authenticated customer (order owner).
 */
export async function requestDeliveryOtp(customerId: string, orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, userId: true, status: true },
  });
  const orderUser = order ? await prisma.user.findUnique({
    where: { id: order.userId },
    select: { phone: true },
  }) : null;
  if (!order || order.userId !== customerId) {
    throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  }
  if (!["OUT_FOR_DELIVERY", "ARRIVED"].includes(order.status)) {
    throw new HttpError(409, "An OTP is only available once your delivery partner is on the way.", "ORDER_NOT_ELIGIBLE");
  }

  const plainOtp = await generateOtp(orderId);

  // Send OTP to customer's registered mobile number (best-effort, never breaks the flow)
  const phone = orderUser?.phone ?? null;
  if (phone) {
    const { sendDeliveryOtp: sendOtpSms } = await import("../../lib/sms");
    sendOtpSms(phone, plainOtp, orderId).catch(() => undefined);
  }

  return { otp: plainOtp, expiresInMinutes: Number(process.env.OTP_TTL_MINUTES ?? 10) };
}

/**
 * Delivery partner submits the OTP the customer shared.
 * On success: marks order DELIVERED, invalidates OTP, fires notifications.
 */
export async function verifyDeliveryOtp(deliveryUserId: string, orderId: string, candidate: string) {
  if (typeof candidate !== "string" || !/^\d{6}$/.test(candidate)) {
    throw new HttpError(400, "Please enter a valid 6-digit OTP.", "INVALID_OTP_FORMAT");
  }

  const assignment = await loadOwnedAssignment(deliveryUserId, orderId);
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, status: true, userId: true },
  });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  if (!["OUT_FOR_DELIVERY", "ARRIVED"].includes(order.status)) {
    throw new HttpError(409, "This order is not eligible for OTP verification.", "ORDER_NOT_ELIGIBLE");
  }

  const result = await verifyOtp(orderId, candidate);

  switch (result) {
    case "expired":
      throw new HttpError(410, "OTP has expired. Ask the customer to request a new one.", "OTP_EXPIRED");
    case "locked":
      await notifyAdminsPush({
        title: "Delivery Verification Locked",
        body: `Order #${orderId.slice(-8).toUpperCase()} has exceeded OTP attempts. Manual intervention may be required.`,
        data: { type: "OTP_LOCKED", orderId },
      });
      throw new HttpError(429, "Too many incorrect attempts. Please contact support.", "OTP_LOCKED");
    case "not_found":
      throw new HttpError(404, "No active OTP found. Ask the customer to generate one from the app.", "OTP_NOT_FOUND");
    case "wrong":
      throw new HttpError(400, "Incorrect OTP. Please check with the customer and try again.", "OTP_WRONG");
    case "ok":
      break;
  }

  // OTP correct – complete the delivery in a transaction.
  await prisma.$transaction(async (tx: any) => {
    const { transitionOrderTx } = await import("../orders/order-lifecycle");
    await transitionOrderTx(tx, {
      orderId,
      to: "DELIVERED",
      actorId: deliveryUserId,
      allowedFrom: ["OUT_FOR_DELIVERY", "ARRIVED"] as any,
      note: "Delivery verified by customer OTP",
    });
    await tx.deliveryAssignment.update({
      where: { id: assignment.id },
      data: { deliveredAt: new Date() },
    });
  });

  await createAuditLog(deliveryUserId, "delivery_otp_verified", "DeliveryAssignment", assignment.id, { orderId });

  // Notify customer of successful delivery.
  notifyDeliveryCompletedPush(order.userId, orderId);

  return { delivered: true, orderId };
}

/**
 * Delivery partner requests an OTP resend to the customer's phone.
 * Partner cannot see the OTP — this just triggers an SMS/notification to the customer.
 */
export async function resendCustomerOtp(deliveryUserId: string, orderId: string) {
  // Confirm partner owns this assignment
  await loadOwnedAssignment(deliveryUserId, orderId);

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { status: true, userId: true },
  });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  if (!["OUT_FOR_DELIVERY", "ARRIVED"].includes(order.status)) {
    throw new HttpError(409, "Order is not in a deliverable state.", "ORDER_NOT_ELIGIBLE");
  }

  // Regenerate OTP (this enforces the resend cooldown in otp.ts)
  const plainOtp = await generateOtp(orderId);

  // Look up customer phone separately
  const resendUser = await prisma.user.findUnique({ where: { id: order.userId }, select: { phone: true } });
  const phone = resendUser?.phone ?? null;
  if (phone) {
    const { sendDeliveryOtp: sendOtpSms } = await import("../../lib/sms");
    sendOtpSms(phone, plainOtp, orderId).catch(() => undefined);
  }

  // Also send in-app push notification
  notifyDeliveryPartnerArrivedPush(order.userId, orderId);

  return { resent: true };
}
