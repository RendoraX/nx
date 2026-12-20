import type { NextFunction, Request, Response } from "express";
import { cancelUserOrder, createOrderForUser, getOrderById, getOrdersForUser } from "./orders.service";
import { withIdempotency } from "../../lib/idempotency";

interface AuthRequest extends Request {
  user?: { id: string };
}

type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => fn(req, res).catch(next);

export const createOrderEndpoint = handle(async (req, res) => {
  const userId = req.user!.id;
  const result = await withIdempotency(req, `order:${userId}`, async () => {
    const order = await createOrderForUser(userId, req.body);
    return { status: 201, body: { message: "Order created", order, success: true } };
  });
  return res.status(result.status).json(result.body);
});

export const listOrdersEndpoint = handle(async (req, res) => {
  const orders = await getOrdersForUser(req.user!.id);
  return res.status(200).json({ orders, success: true });
});

export const getOrderEndpoint = handle(async (req, res) => {
  const order = await getOrderById(req.user!.id, String(req.params.id));
  return res.status(200).json({ order, message: "Order fetched", success: true });
});

export const cancelOrderEndpoint = handle(async (req, res) => {
  const order = await cancelUserOrder(req.user!.id, String(req.params.id));
  return res.status(200).json({ message: "Order cancelled", order, success: true });
});
