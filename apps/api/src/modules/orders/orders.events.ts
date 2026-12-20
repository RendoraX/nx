// Customer emails for orders, sent after the database change has committed.
//
// Status changes happen inside transactions (transitionOrderTx). An email must never go out for a
// change that rolled back, so the send is scheduled outside the transaction and first re-reads the
// order: it only sends if the order really is in the expected state. Email is best-effort: a failed
// send is logged and never breaks the order flow.

import { prisma } from "../../../../../packages/database/src/client";
import {
  orderPlacedEmail,
  orderStatusEmail,
  ORDER_STATUSES_WITH_EMAIL,
  type OrderEmailData,
} from "../../../../../packages/email/src/index";

type Kind = "placed" | "status";

const sent = new Set<string>(); // de-duplicates within this process
const RETRY_DELAYS_MS = [400, 2_000, 8_000];

async function loadOrder(orderId: string): Promise<OrderEmailData | null> {
  const order: any = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: { select: { name: true, email: true } },
      Address: true,
      payment: { select: { provider: true } },
      items: { include: { variant: { select: { size: true, product: { select: { name: true } } } } } },
    },
  });
  if (!order?.user?.email) return null;
  return {
    id: order.id,
    customerName: order.user.name,
    email: order.user.email,
    status: order.status,
    paymentMethod: order.payment?.provider ?? "RAZORPAY",
    items: order.items.map((i: any) => ({
      name: i.variant?.product?.name ?? (order.kitName || "Item"),
      size: i.variant?.size ?? null,
      quantity: i.quantity,
      price: Number(i.price),
    })),
    subtotal: Number(order.subtotal),
    shipping: Number(order.shippingAmount),
    discount: Number(order.discountAmount ?? 0),
    total: Number(order.totalAmount),
    couponCode: order.couponCode,
    address: order.Address
      ? {
          fullName: order.Address.fullName,
          phone: order.Address.phone,
          line1: order.Address.line1,
          line2: order.Address.line2,
          postalCode: order.Address.postalCode,
        }
      : null,
  };
}

function schedule(orderId: string, kind: Kind, expectedStatus: string | null, attempt = 0) {
  if (process.env.ORDER_EMAILS === "off") return;
  const key = `${orderId}:${kind}:${expectedStatus ?? ""}`;
  if (sent.has(key)) return;

  const timer = setTimeout(async () => {
    try {
      if (expectedStatus) {
        // The status-history row is written in the same transaction as the change, so it exists
        // only once that change has committed (the order itself may already have moved on).
        const committed = await prisma.orderStatusHistory.findFirst({ where: { orderId, status: expectedStatus as any }, select: { id: true } });
        if (!committed) {
          // Not committed yet, or rolled back. Try again a few times, then give up.
          if (attempt + 1 < RETRY_DELAYS_MS.length) schedule(orderId, kind, expectedStatus, attempt + 1);
          return;
        }
      }
      const data = await loadOrder(orderId);
      if (!data) return;
      if (expectedStatus) data.status = expectedStatus;
      if (sent.has(key)) return;
      sent.add(key);
      if (sent.size > 5_000) sent.clear();
      if (kind === "placed") await orderPlacedEmail(data);
      else await orderStatusEmail(data);
    } catch (error: any) {
      console.error(
        JSON.stringify({ level: "error", message: "email_send_failed", kind: `order_${kind}`, orderId, error: String(error?.message ?? error) }),
      );
    }
  }, RETRY_DELAYS_MS[attempt]);
  timer.unref?.();
}

/** Order placed with cash on delivery, or an online payment succeeded. */
export function notifyOrderPlaced(orderId: string, expectedStatus: string | null = null) {
  schedule(orderId, "placed", expectedStatus);
}

/** Order moved to a status the customer is told about (picked up, out for delivery, delivered, cancelled). */
export function notifyOrderStatus(orderId: string, status: string) {
  if (!ORDER_STATUSES_WITH_EMAIL.includes(status)) return;
  schedule(orderId, "status", status);
}
