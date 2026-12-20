import crypto from "node:crypto";
import { prisma } from "../../../../../packages/database/src/client";
import { createAuditLog } from "../../lib/audit";
import { toPaise } from "../../lib/money";
import { HttpError } from "../../middleware/error.middleware";
import { transitionOrderTx } from "../orders/order-lifecycle";
import { getGateway, getKeySecret, getPublicKeyId, getWebhookSecret } from "../../utils/payment/rzr";
import { verifyPaymentSchema } from "./payments.schema";
import type { VerifyPaymentDTO } from "./payments.types";

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** Razorpay checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyPaymentSignature(payload: VerifyPaymentDTO) {
  const expected = crypto
    .createHmac("sha256", getKeySecret())
    .update(`${payload.razorpay_order_id}|${payload.razorpay_payment_id}`)
    .digest("hex");
  return safeEqualHex(expected, payload.razorpay_signature);
}

/** Razorpay webhook signature: HMAC_SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody: Buffer, signature: string | undefined) {
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", getWebhookSecret()).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

async function loadOwnedOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId }, include: { payment: true } });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  return order;
}

/**
 * Creates (or returns the existing) Razorpay order for one of the user's PENDING orders.
 * The amount always comes from the order total stored in the database; anything the client
 * sends as an amount is ignored.
 */
export async function createPaymentOrder(userId: string, payload: { orderId?: string }) {
  const orderId = String(payload?.orderId ?? "");
  if (!orderId) throw new HttpError(400, "Order ID is required.", "VALIDATION_ERROR");

  const order = await loadOwnedOrder(userId, orderId);
  const payment = order.payment;
  if (!payment || payment.provider !== "RAZORPAY") {
    throw new HttpError(400, "This order does not use online payment.", "NOT_ONLINE_PAYMENT");
  }
  if (order.status !== "PENDING" || payment.status !== "PENDING") {
    throw new HttpError(409, "This order can no longer be paid.", "ORDER_NOT_PAYABLE");
  }

  const amountPaise = toPaise(order.totalAmount);
  const respond = (razorpayOrderId: string) => ({
    ...payment,
    transactionId: razorpayOrderId,
    razorpayOrderId,
    amount: amountPaise, // paise, as Razorpay Checkout expects
    currency: "INR",
    keyId: getPublicKeyId(),
  });

  if (payment.transactionId) return respond(payment.transactionId);

  const rzpOrder = await getGateway().orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt: order.id,
    notes: { orderId: order.id },
  });

  // Only the first concurrent request stores its gateway order id.
  const stored = await prisma.payment.updateMany({
    where: { id: payment.id, transactionId: null },
    data: { transactionId: rzpOrder.id },
  });
  if (stored.count !== 1) {
    const current = await prisma.payment.findUnique({ where: { id: payment.id } });
    return respond(current!.transactionId!);
  }

  await createAuditLog(userId, "payment_order_created", "Payment", payment.id, {
    orderId: order.id,
    razorpayOrderId: rzpOrder.id,
    amountPaise,
  });
  return respond(rzpOrder.id);
}

/**
 * Marks a payment captured and confirms the order. Idempotent and race-safe: used by both the
 * browser verification callback and the provider webhook, whichever arrives first wins.
 */
export async function confirmPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  amountPaise?: number;
  source: "checkout" | "webhook";
  userId?: string;
}) {
  return prisma.$transaction(async (tx: any) => {
    const payment = await tx.payment.findFirst({
      where: { transactionId: params.razorpayOrderId, provider: "RAZORPAY" },
      include: { order: true },
    });
    if (!payment) throw new HttpError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
    if (params.userId && payment.order.userId !== params.userId) {
      throw new HttpError(404, "Payment not found.", "PAYMENT_NOT_FOUND");
    }
    if (params.amountPaise !== undefined && params.amountPaise !== toPaise(payment.amount)) {
      await tx.auditLog.create({
        data: {
          action: "payment_amount_mismatch",
          entity: "Payment",
          entityId: payment.id,
          metadata: { expected: toPaise(payment.amount), received: params.amountPaise, ...params } as any,
        },
      });
      throw new HttpError(400, "Payment amount mismatch.", "AMOUNT_MISMATCH");
    }

    if (payment.status === "SUCCESS" || payment.status === "REFUNDED") {
      return { payment, orderStatus: payment.order.status, alreadyProcessed: true };
    }

    const marked = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: ["PENDING", "FAILED"] } },
      data: { status: "SUCCESS" },
    });
    if (marked.count !== 1) {
      return { payment, orderStatus: payment.order.status, alreadyProcessed: true };
    }

    let orderStatus = payment.order.status;
    if (payment.order.status === "PENDING") {
      await transitionOrderTx(tx, {
        orderId: payment.orderId,
        to: "CONFIRMED",
        actorId: params.userId ?? null,
        note: `Payment captured (${params.source}).`,
      });
      orderStatus = "CONFIRMED";
    } else {
      // Money arrived for an order that is no longer payable (e.g. it was cancelled after the
      // reservation expired). Flag it loudly so the admin refunds it.
      await tx.auditLog.create({
        data: {
          action: "payment_captured_for_inactive_order",
          entity: "Payment",
          entityId: payment.id,
          metadata: { orderId: payment.orderId, orderStatus: payment.order.status, razorpayPaymentId: params.razorpayPaymentId },
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: "payment_captured",
        entity: "Payment",
        entityId: payment.id,
        metadata: { orderId: payment.orderId, razorpayOrderId: params.razorpayOrderId, razorpayPaymentId: params.razorpayPaymentId, source: params.source },
      },
    });

    const updated = await tx.payment.findUnique({ where: { id: payment.id } });
    return { payment: updated, orderStatus, alreadyProcessed: false };
  });
}

// Browser callback after Razorpay Checkout succeeds. Never trusted without the HMAC signature.
export async function verifyPayment(userId: string, payload: VerifyPaymentDTO) {
  const data = verifyPaymentSchema.parse(payload);
  if (!verifyPaymentSignature(data)) {
    await createAuditLog(userId, "payment_signature_invalid", "Payment", null, { razorpayOrderId: data.razorpay_order_id });
    throw new HttpError(400, "Invalid payment signature.", "INVALID_SIGNATURE");
  }
  return confirmPayment({
    razorpayOrderId: data.razorpay_order_id,
    razorpayPaymentId: data.razorpay_payment_id,
    source: "checkout",
    userId,
  });
}

/**
 * Called by the website when the customer closes the payment window or the payment fails.
 * Cancels the still-unpaid order and releases its stock. The order is kept (never deleted) so the
 * history stays intact.
 */
export async function failPayment(userId: string, orderId: string, reason?: string) {
  const order = await loadOwnedOrder(userId, orderId);
  if (!order.payment || order.payment.status !== "PENDING" || order.status !== "PENDING") {
    throw new HttpError(409, "Only unpaid pending orders can be marked as failed.", "ORDER_NOT_PENDING");
  }
  await prisma.$transaction((tx: any) =>
    transitionOrderTx(tx, {
      orderId,
      to: "CANCELLED",
      actorId: userId,
      allowedFrom: ["PENDING"],
      note: `Payment not completed (${String(reason ?? "failed").slice(0, 60)}).`,
    }),
  );
  await createAuditLog(userId, "payment_failed", "Payment", order.payment.id, { orderId, reason });
  return { payment: await prisma.payment.findUnique({ where: { orderId } }) };
}

export async function getPaymentForUser(userId: string, orderId: string) {
  const order = await loadOwnedOrder(userId, orderId);
  return order.payment;
}

/**
 * Provider webhook. The caller has already verified the signature over the raw body.
 * Handles: payment.captured / order.paid (confirm), payment.failed (log), refund.processed.
 */
export async function handlePaymentWebhook(event: any) {
  const type = String(event?.event ?? "");
  const paymentEntity = event?.payload?.payment?.entity;

  if (type === "payment.captured" || type === "order.paid") {
    if (!paymentEntity?.order_id || !paymentEntity?.id) return { ok: true, ignored: "missing_entity" };
    const result = await confirmPayment({
      razorpayOrderId: paymentEntity.order_id,
      razorpayPaymentId: paymentEntity.id,
      amountPaise: Number(paymentEntity.amount),
      source: "webhook",
    });
    return { ok: true, status: result.orderStatus };
  }

  if (type === "payment.failed") {
    const payment = paymentEntity?.order_id
      ? await prisma.payment.findFirst({ where: { transactionId: paymentEntity.order_id } })
      : null;
    // A failed attempt does not cancel the order: the customer can retry until the reservation
    // expires (see jobs/expire-reservations).
    await createAuditLog(null, "payment_attempt_failed", "Payment", payment?.id ?? null, {
      razorpayOrderId: paymentEntity?.order_id,
      code: paymentEntity?.error_code,
    });
    return { ok: true };
  }

  if (type === "refund.processed") {
    const refund = event?.payload?.refund?.entity;
    const payment = paymentEntity?.order_id
      ? await prisma.payment.findFirst({ where: { transactionId: paymentEntity.order_id } })
      : null;
    if (payment) {
      await prisma.payment.updateMany({ where: { id: payment.id, status: "SUCCESS" }, data: { status: "REFUNDED" } });
      await createAuditLog(null, "refund_processed", "Payment", payment.id, { refundId: refund?.id });
    }
    return { ok: true };
  }

  return { ok: true, ignored: type || "unknown" };
}

/** Admin: refund the captured Razorpay payment of a cancelled order. */
export async function refundOrderPayment(adminId: string, orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { payment: true } });
  if (!order?.payment) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  if (order.status !== "CANCELLED") throw new HttpError(409, "Cancel the order before refunding.", "ORDER_NOT_CANCELLED");
  if (order.payment.provider !== "RAZORPAY" || order.payment.status !== "SUCCESS" || !order.payment.transactionId) {
    throw new HttpError(409, "There is no captured online payment to refund.", "NOTHING_TO_REFUND");
  }

  const gateway = getGateway();
  const payments = await gateway.orders.fetchPayments(order.payment.transactionId);
  const captured = payments.items.find((p) => p.status === "captured");
  if (!captured) throw new HttpError(409, "No captured payment found at the provider.", "NOTHING_TO_REFUND");

  const refund = await gateway.payments.refund(captured.id, {
    amount: Number(captured.amount),
    notes: { orderId: order.id },
  });
  await prisma.payment.updateMany({ where: { id: order.payment.id, status: "SUCCESS" }, data: { status: "REFUNDED" } });
  await createAuditLog(adminId, "refund_issued", "Payment", order.payment.id, { orderId, refundId: refund.id });
  return { refundId: refund.id, status: "REFUNDED" };
}
