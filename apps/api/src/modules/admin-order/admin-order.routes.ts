import { Router } from "express";
import { requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import { cancelAdminOrderEndpoint, getAdminOrderEndpoint, listAdminOrdersEndpoint, orderSummaryEndpoint, refundAdminOrderEndpoint, updateAdminOrderStatusEndpoint } from "./admin-order.controller";

const router = Router();

router.use("/admin/orders", requireAdmin, limiters.admin);
router.get("/admin/orders", listAdminOrdersEndpoint);
router.get("/admin/orders/summary", orderSummaryEndpoint);
router.get("/admin/orders/:id", getAdminOrderEndpoint);
router.patch("/admin/orders/:id/status", updateAdminOrderStatusEndpoint);
router.post("/admin/orders/:id/refund", refundAdminOrderEndpoint);
router.patch("/admin/orders/:id/cancel", cancelAdminOrderEndpoint);

export default router;
