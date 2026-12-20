import { Router } from "express";
import { authMiddleware, requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import {
  createCouponEndpoint,
  deleteCouponEndpoint,
  getCouponEndpoint,
  listCouponsEndpoint,
  setCouponStatusEndpoint,
  updateCouponEndpoint,
  validateCouponEndpoint,
} from "./coupons.controller";

const router = Router();

// Customer: preview a coupon against the server-side cart (does not reserve or use it).
router.post("/coupons/validate", authMiddleware, limiters.coupon, validateCouponEndpoint);

// Admin
router.use("/admin/coupons", requireAdmin, limiters.admin);
router.get("/admin/coupons", listCouponsEndpoint);
router.post("/admin/coupons", createCouponEndpoint);
router.get("/admin/coupons/:id", getCouponEndpoint);
router.put("/admin/coupons/:id", updateCouponEndpoint);
router.patch("/admin/coupons/:id/status", setCouponStatusEndpoint);
router.delete("/admin/coupons/:id", deleteCouponEndpoint);

export default router;
