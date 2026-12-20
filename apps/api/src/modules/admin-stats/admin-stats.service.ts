import { prisma } from "../../../../../packages/database/src/client";
import { couponStatus } from "../coupons/coupon-engine";

/**
 * Dashboard numbers, all computed from the database.
 *
 * Definitions (shown in the UI too):
 *  - Revenue: total of orders whose payment is captured (online paid, or COD collected on
 *    delivery), excluding cancelled orders and refunded payments.
 *  - Order value (booked): total of all non-cancelled orders, paid or not.
 *  - Days are calendar days in India Standard Time.
 */

const TZ = "Asia/Kolkata";
export const LOW_STOCK_THRESHOLD = Number(process.env.LOW_STOCK_THRESHOLD ?? 10);
const STATUSES = ["PENDING", "CONFIRMED", "PACKED", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"] as const;

const num = (v: unknown) => Number(v ?? 0);

function rangeStart(days: number) {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() - (days - 1));
  // Back off a further IST offset so the first IST day is fully included.
  return new Date(d.getTime() - 5.5 * 3600 * 1000);
}

export async function getOverview(daysParam: number) {
  const days = [7, 30, 90, 365].includes(daysParam) ? daysParam : 30;
  const since = rangeStart(days);
  const now = new Date();

  const [
    totalOrders,
    statusGroups,
    revenueAll,
    revenueRange,
    bookedRange,
    customers,
    newCustomersRange,
    products,
    activeProducts,
    partners,
    availablePartners,
    coupons,
    awaitingAssignment,
    recentOrders,
    recentCustomers,
    lowStock,
    outOfStock,
    paymentSplit,
  ] = await Promise.all([
    prisma.order.count(),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.aggregate({ where: { status: { not: "CANCELLED" }, payment: { status: "SUCCESS" } }, _sum: { totalAmount: true } }),
    prisma.order.aggregate({
      where: { status: { not: "CANCELLED" }, payment: { status: "SUCCESS" }, createdAt: { gte: since } },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.order.aggregate({ where: { status: { not: "CANCELLED" }, createdAt: { gte: since } }, _sum: { totalAmount: true, discountAmount: true }, _count: { _all: true } }),
    prisma.user.count({ where: { role: "USER" } }),
    prisma.user.count({ where: { role: "USER", createdAt: { gte: since } } }),
    prisma.product.count(),
    prisma.product.count({ where: { isActive: true } }),
    prisma.user.count({ where: { role: "DELIVERY", isActive: true } }),
    prisma.user.count({ where: { role: "DELIVERY", isActive: true, isAvailable: true } }),
    prisma.coupon.findMany({ select: { isActive: true, startsAt: true, expiresAt: true, usageLimit: true, usedCount: true } }),
    prisma.order.count({ where: { status: "READY_FOR_DISPATCH", delivery: null } }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        id: true, status: true, totalAmount: true, createdAt: true, type: true,
        user: { select: { id: true, name: true, email: true } },
        payment: { select: { provider: true, status: true } },
        delivery: { select: { deliveryBoy: { select: { name: true } } } },
      },
    }),
    prisma.user.findMany({
      where: { role: "USER" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, name: true, email: true, createdAt: true, isVerified: true, _count: { select: { orders: true } } },
    }),
    prisma.inventory.findMany({
      where: { stock: { lte: LOW_STOCK_THRESHOLD } },
      orderBy: { stock: "asc" },
      take: 10,
      select: { stock: true, reserved: true, variant: { select: { id: true, size: true, sku: true, product: { select: { id: true, name: true, isActive: true } } } } },
    }),
    prisma.inventory.count({ where: { stock: 0 } }),
    prisma.payment.groupBy({
      by: ["provider", "status"],
      where: { order: { createdAt: { gte: since } } },
      _count: { _all: true },
      _sum: { amount: true },
    }),
  ]);

  const statusCounts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const g of statusGroups as any[]) statusCounts[g.status] = g._count._all;

  // Daily series (IST calendar days), zero-filled.
  const daily: Array<{ day: Date; orders: bigint; booked: unknown; revenue: unknown; cancelled: bigint }> = await prisma.$queryRaw`
    SELECT date_trunc('day', o."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${TZ}) AS day,
           COUNT(*) AS orders,
           COALESCE(SUM(o."totalAmount") FILTER (WHERE o.status::text <> 'CANCELLED'), 0) AS booked,
           COALESCE(SUM(o."totalAmount") FILTER (WHERE o.status::text <> 'CANCELLED' AND p.status::text = 'SUCCESS'), 0) AS revenue,
           COUNT(*) FILTER (WHERE o.status::text = 'CANCELLED') AS cancelled
    FROM "Order" o LEFT JOIN "Payment" p ON p."orderId" = o.id
    WHERE o."createdAt" >= ${since}
    GROUP BY 1 ORDER BY 1`;
  const byDay = new Map(daily.map((d) => [new Date(d.day).toISOString().slice(0, 10), d]));
  const series: Array<{ date: string; orders: number; revenue: number; booked: number; cancelled: number }> = [];
  const todayIst = new Date(Date.now() + 5.5 * 3600 * 1000);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(todayIst.getUTCFullYear(), todayIst.getUTCMonth(), todayIst.getUTCDate() - i));
    const key = d.toISOString().slice(0, 10);
    const row = byDay.get(key);
    series.push({ date: key, orders: num(row?.orders), revenue: num(row?.revenue), booked: num(row?.booked), cancelled: num(row?.cancelled) });
  }

  // Best sellers in range (non-cancelled orders).
  const best: Array<{ productId: string; name: string; units: bigint; sales: unknown }> = await prisma.$queryRaw`
    SELECT oi."productId" AS "productId", pr.name AS name, SUM(oi.quantity) AS units, SUM(oi.quantity * oi.price) AS sales
    FROM "OrderItem" oi
    JOIN "Order" o ON o.id = oi."orderId"
    JOIN "Product" pr ON pr.id = oi."productId"
    WHERE o.status::text <> 'CANCELLED' AND o."createdAt" >= ${since}
    GROUP BY oi."productId", pr.name
    ORDER BY units DESC, sales DESC
    LIMIT 8`;

  const today = series[series.length - 1];
  return {
    rangeDays: days,
    generatedAt: now,
    totals: {
      orders: totalOrders,
      revenue: num(revenueAll._sum.totalAmount),
      customers,
      products,
      activeProducts,
      deliveryPartners: partners,
      availablePartners,
      activeDiscounts: coupons.filter((c) => couponStatus(c as any, now) === "ACTIVE").length,
      awaitingAssignment,
      outOfStock,
    },
    range: {
      revenue: num(revenueRange._sum.totalAmount),
      paidOrders: revenueRange._count._all,
      orders: bookedRange._count._all,
      bookedValue: num(bookedRange._sum.totalAmount),
      discountsGiven: num(bookedRange._sum.discountAmount),
      averageOrderValue: bookedRange._count._all ? num(bookedRange._sum.totalAmount) / bookedRange._count._all : 0,
      newCustomers: newCustomersRange,
    },
    today: { orders: today?.orders ?? 0, revenue: today?.revenue ?? 0 },
    statusCounts,
    series,
    bestSellers: best.map((b) => ({ productId: b.productId, name: b.name, units: num(b.units), sales: num(b.sales) })),
    lowStock: lowStock.map((i) => ({
      productId: i.variant.product.id,
      name: i.variant.product.name,
      variant: i.variant.size,
      sku: i.variant.sku,
      stock: i.stock,
      reserved: i.reserved,
      isActive: i.variant.product.isActive,
    })),
    lowStockThreshold: LOW_STOCK_THRESHOLD,
    paymentSplit: (paymentSplit as any[]).map((p) => ({ provider: p.provider, status: p.status, count: p._count._all, amount: num(p._sum.amount) })),
    recentOrders,
    recentCustomers,
  };
}

export async function getOrderSummary() {
  const [groups, awaiting, unassignedOpen] = await Promise.all([
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.order.count({ where: { status: "READY_FOR_DISPATCH", delivery: null } }),
    prisma.order.count({ where: { status: { in: ["CONFIRMED", "PACKED"] }, delivery: null } }),
  ]);
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<string, number>;
  for (const g of groups as any[]) counts[g.status] = g._count._all;
  return { counts, total: Object.values(counts).reduce((a, b) => a + b, 0), awaitingAssignment: awaiting, unassignedOpen };
}
