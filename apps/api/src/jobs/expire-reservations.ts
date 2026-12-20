import { prisma } from "../../../../packages/database/src/client";
import { transitionOrder } from "../modules/orders/order-lifecycle";
import { runtime } from "../config/runtime";

/**
 * Releases stock held by online-payment orders that were never paid.
 * An order is expired when it is still PENDING, its Razorpay payment is still PENDING, and it is
 * older than RESERVATION_TTL_MINUTES. Each order is cancelled through the lifecycle module, which
 * is compare-and-set, so a payment that lands at the same moment wins cleanly (and a payment that
 * lands later is flagged for refund).
 */
export async function expireUnpaidReservations(now = new Date()) {
  const cutoff = new Date(now.getTime() - runtime.reservationTtlMinutes * 60_000);
  const stale = await prisma.order.findMany({
    where: {
      status: "PENDING",
      createdAt: { lt: cutoff },
      payment: { provider: "RAZORPAY", status: "PENDING" },
    },
    select: { id: true },
    take: 200,
  });

  let expired = 0;
  for (const { id } of stale) {
    try {
      await transitionOrder({ orderId: id, to: "CANCELLED", allowedFrom: ["PENDING"], note: "Payment not received in time; reservation released." });
      expired += 1;
    } catch {
      // Lost a race with a payment or another worker — fine.
    }
  }
  return { checked: stale.length, expired };
}
