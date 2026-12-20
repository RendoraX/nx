import { prisma } from "../../../../../packages/database/src/client";
import { createAuditLog } from "../../lib/audit";
import { HttpError } from "../../middleware/error.middleware";

/** Admin customer management. Only role USER accounts; never returns password hashes/tokens. */

export async function listCustomers(params: { q?: string; status?: string; page?: number; limit?: number; sort?: string }) {
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(params.limit) || 25));
  const q = String(params.q ?? "").trim().slice(0, 100);
  const where: any = { role: "USER" };
  if (params.status === "active") where.isActive = true;
  if (params.status === "disabled") where.isActive = false;
  if (params.status === "unverified") where.isVerified = false;
  if (q) where.OR = [{ name: { contains: q, mode: "insensitive" } }, { email: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }];

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: { createdAt: params.sort === "oldest" ? "asc" : "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true, name: true, email: true, phone: true, isActive: true, isVerified: true, createdAt: true,
        _count: { select: { orders: true } },
      },
    }),
    prisma.user.count({ where }),
  ]);

  // Spend (non-cancelled) and last order date for this page of customers in one query.
  const ids = rows.map((r) => r.id);
  const spend = ids.length
    ? await prisma.order.groupBy({
        by: ["userId"],
        where: { userId: { in: ids }, status: { not: "CANCELLED" } },
        _sum: { totalAmount: true },
        _max: { createdAt: true },
      })
    : [];
  const byUser = new Map((spend as any[]).map((s) => [s.userId, s]));
  const customers = rows.map((r) => ({
    ...r,
    ordersCount: r._count.orders,
    totalSpent: Number(byUser.get(r.id)?._sum.totalAmount ?? 0),
    lastOrderAt: byUser.get(r.id)?._max.createdAt ?? null,
  }));

  const [all, disabled, unverified] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.user.count({ where: { role: "USER", isActive: false } }),
    prisma.user.count({ where: { role: "USER", isVerified: false } }),
  ]);
  return { customers, total, page, limit, summary: { total: all, active: all - disabled, disabled, unverified } };
}

export async function getCustomer(id: string) {
  const user = await prisma.user.findFirst({
    where: { id, role: "USER" },
    select: {
      id: true, name: true, email: true, phone: true, isActive: true, isVerified: true, createdAt: true,
      addresses: { where: { isDeleted: false }, orderBy: { isDefault: "desc" } },
      sessions: { where: { revoked: false, expiresAt: { gt: new Date() } }, select: { id: true, lastUsedAt: true, createdAt: true, userAgent: true } },
    },
  });
  if (!user) throw new HttpError(404, "Customer not found.", "NOT_FOUND");
  const [orders, spend] = await Promise.all([
    prisma.order.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true, status: true, totalAmount: true, discountAmount: true, couponCode: true, createdAt: true, type: true,
        payment: { select: { provider: true, status: true } },
        _count: { select: { items: true } },
      },
    }),
    prisma.order.aggregate({ where: { userId: id, status: { not: "CANCELLED" } }, _sum: { totalAmount: true }, _count: { _all: true } }),
  ]);
  return {
    ...user,
    activeSessions: user.sessions.length,
    sessions: undefined,
    orders,
    stats: { orders: orders.length, completedOrders: spend._count._all, totalSpent: Number(spend._sum.totalAmount ?? 0) },
  };
}

export async function setCustomerActive(adminId: string, id: string, isActive: boolean) {
  const res = await prisma.user.updateMany({ where: { id, role: "USER" }, data: { isActive: Boolean(isActive) } });
  if (!res.count) throw new HttpError(404, "Customer not found.", "NOT_FOUND");
  if (!isActive) await prisma.session.updateMany({ where: { userId: id }, data: { revoked: true } });
  await createAuditLog(adminId, isActive ? "customer_enabled" : "customer_disabled", "User", id);
  return getCustomer(id);
}
