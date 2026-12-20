import type { NextFunction, Request, Response } from "express";
import {
  createPaymentOrder,
  failPayment,
  getPaymentForUser,
  handlePaymentWebhook,
  verifyPayment,
  verifyWebhookSignature,
} from "./payments.service";
import { withIdempotency } from "../../lib/idempotency";
import { getRedis } from "../../lib/redis";

interface AuthRequest extends Request {
  user?: { id: string };
}
type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => fn(req, res).catch(next);

export const createPaymentOrderEndpoint = handle(async (req, res) => {
  const userId = req.user!.id;
  const result = await withIdempotency(req, `payorder:${userId}`, async () => ({
    status: 201,
    body: { payment: await createPaymentOrder(userId, { orderId: req.body?.orderId }), success: true },
  }));
  return res.status(result.status).json(result.body);
});

export const verifyPaymentEndpoint = handle(async (req, res) => {
  const result = await verifyPayment(req.user!.id, req.body);
  return res.status(200).json({ success: true, result });
});

export const paymentDetailsEndpoint = handle(async (req, res) => {
  const payment = await getPaymentForUser(req.user!.id, String(req.params.orderId));
  return res.status(200).json({ payment, success: true });
});

export const failPaymentEndpoint = handle(async (req, res) => {
  const result = await failPayment(req.user!.id, String(req.params.orderId), req.body?.reason);
  return res.status(200).json({ ...result, success: true });
});

/**
 * Razorpay webhook. Mounted with express.raw() so the signature is checked over the exact bytes
 * Razorpay signed. Unsigned / forged requests are rejected before any processing.
 */
export const webhookEndpoint = async (req: Request, res: Response) => {
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from("");
  const signature = req.headers["x-razorpay-signature"] as string | undefined;

  let valid = false;
  try {
    valid = verifyWebhookSignature(raw, signature);
  } catch {
    valid = false; // secret not configured
  }
  if (!valid) {
    console.warn(JSON.stringify({ level: "warn", message: "webhook_signature_invalid", ip: req.ip }));
    return res.status(400).json({ success: false, message: "Invalid signature." });
  }

  let event: any;
  try {
    event = JSON.parse(raw.toString("utf8"));
  } catch {
    return res.status(400).json({ success: false, message: "Malformed payload." });
  }

  // Replay / duplicate delivery guard (processing is idempotent anyway).
  const eventId = req.headers["x-razorpay-event-id"] as string | undefined;
  const redis = eventId ? await getRedis() : null;
  if (redis && eventId) {
    const fresh = await redis.set(`webhook:rzp:${eventId}`, "1", { NX: true, EX: 7 * 24 * 3600 });
    if (!fresh) return res.status(200).json({ ok: true, duplicate: true });
  }

  try {
    const result = await handlePaymentWebhook(event);
    return res.status(200).json(result);
  } catch (error: any) {
    if (redis && eventId) await redis.del(`webhook:rzp:${eventId}`).catch(() => undefined);
    const status = error?.status && error.status < 500 ? 200 : 500; // 5xx makes Razorpay retry
    console.error(JSON.stringify({ level: "error", message: "webhook_processing_failed", error: String(error?.message ?? error) }));
    return res.status(status).json({ ok: false });
  }
};
