import type { NextFunction, Request, Response } from "express";
import { updateAdminOrderStatus } from "./admin-order.service";
import { prisma } from "../../../../../packages/database/src/client";
import { refundOrderPayment } from "../payments/payments.service";
import { HttpError } from "../../middleware/error.middleware";
import { getOrderSummary } from "../admin-stats/admin-stats.service";

interface AuthRequest extends Request {
  user?: { id: string };
}
type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => fn(req, res).catch(next);

// Only the customer fields needed for fulfilment / support. Never password hashes or tokens.
const customerSelect = { id: true, name: true, email: true, phone: true } as const;

const STATUS_VALUES = ["PENDING", "CONFIRMED", "PACKED", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];

export const listAdminOrdersEndpoint = handle(async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit ?? 50) || 50));
  const status = String(req.query.status ?? "").toUpperCase();
  const q = String(req.query.q ?? "").trim().slice(0, 100);

  const where: any = {};
  if (STATUS_VALUES.includes(status)) where.status = status;
  // "awaiting" = ready for dispatch with nobody assigned (needs manual assignment)
  if (req.query.assignment === "awaiting") {
    where.status = "READY_FOR_DISPATCH";
    where.delivery = null;
  } else if (req.query.assignment === "unassigned") {
    where.delivery = null;
  } else if (req.query.assignment === "assigned") {
    where.delivery = { isNot: null };
  }
  if (req.query.paymentStatus && ["PENDING", "SUCCESS", "FAILED", "REFUNDED"].includes(String(req.query.paymentStatus))) {
    where.payment = { status: String(req.query.paymentStatus) };
  }
  const from = req.query.from ? new Date(String(req.query.from)) : null;
  const to = req.query.to ? new Date(String(req.query.to)) : null;
  if ((from && !isNaN(+from)) || (to && !isNaN(+to))) {
    where.createdAt = { ...(from && !isNaN(+from) ? { gte: from } : {}), ...(to && !isNaN(+to) ? { lte: to } : {}) };
  }
  if (q) {
    where.OR = [
      { id: { contains: q } },
      { user: { email: { contains: q, mode: "insensitive" } } },
      { user: { name: { contains: q, mode: "insensitive" } } },
      { Address: { phone: { contains: q } } },
    ];
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        user: { select: customerSelect },
        Address: true,
        delivery: { include: { deliveryBoy: { select: { id: true, name: true, phone: true } } } },
        payment: { select: { id: true, provider: true, status: true, amount: true } },
        _count: { select: { items: true } },
        statusHistory: { orderBy: { createdAt: "asc" } },
      },
    }),
    prisma.order.count({ where }),
  ]);
  return res.status(200).json({ orders, total, page, limit, success: true });
});

export const getAdminOrderEndpoint = handle(async (req, res) => {
  const order = await prisma.order.findUnique({
    where: { id: String(req.params.id) },
    include: {
      Address: true,
      user: { select: customerSelect },
      delivery: { include: { deliveryBoy: { select: { id: true, name: true, phone: true } } } },
      items: { include: { variant: { include: { product: true } } } },
      payment: true,
      statusHistory: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) throw new HttpError(404, "Order not found.", "ORDER_NOT_FOUND");
  return res.status(200).json({ order, success: true });
});

export const updateAdminOrderStatusEndpoint = handle(async (req, res) => {
  const status = req.body?.status;
  if (!status) throw new HttpError(400, "Order status is required.", "VALIDATION_ERROR");
  const order = await updateAdminOrderStatus(req.user!.id, String(req.params.id), status, req.body?.note);
  return res.status(200).json({ order, success: true });
});

export const orderSummaryEndpoint = handle(async (_req, res) => res.json({ success: true, ...(await getOrderSummary()) }));

export const cancelAdminOrderEndpoint = handle(async (req, res) => {
  const order = await updateAdminOrderStatus(req.user!.id, String(req.params.id), "CANCELLED", req.body?.reason ? `Cancelled by admin: ${String(req.body.reason).slice(0, 200)}` : "Cancelled by admin");
  return res.json({ order, success: true });
});

export const refundAdminOrderEndpoint = handle(async (req, res) => {
  const result = await refundOrderPayment(req.user!.id, String(req.params.id));
  return res.status(200).json({ ...result, success: true });
});
