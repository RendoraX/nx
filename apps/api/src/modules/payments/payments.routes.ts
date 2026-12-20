import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import { createPaymentOrderEndpoint, failPaymentEndpoint, paymentDetailsEndpoint, verifyPaymentEndpoint } from "./payments.controller";

const router = Router();

// The webhook (/payments/webhook) is mounted in app.ts with a raw body parser.
router.post("/payments/create-order", authMiddleware, limiters.payment, createPaymentOrderEndpoint);
router.post("/payments/verify", authMiddleware, limiters.payment, verifyPaymentEndpoint);
router.get("/payments/:orderId", authMiddleware, paymentDetailsEndpoint);
router.post("/payments/:orderId/fail", authMiddleware, limiters.payment, failPaymentEndpoint);

export default router;
