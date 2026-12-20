import { Router } from "express";
import { requireAdmin, requireDelivery, authMiddleware } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";
import {
  arrivedEndpoint,
  requestOtpEndpoint,
  verifyOtpEndpoint,
  resendCustomerOtpEndpoint,
  acceptDeliveryAssignmentEndpoint,
  adminAddPartnerEndpoint,
  adminGetPartnerEndpoint,
  adminListPartnersEndpoint,
  adminPartnerStatusEndpoint,
  assignDeliveryEndpoint,
  declineDeliveryEndpoint,
  deliveredEndpoint,
  deliveryDetailEndpoint,
  failedDeliveryEndpoint,
  listAssignedDeliveriesEndpoint,
  listDeliveryPersonnelEndpoint,
  outForDeliveryEndpoint,
  partnerAvailabilityEndpoint,
  partnerMeEndpoint,
  pickupDeliveryEndpoint,
} from "./delivery.controller";

const router = Router();

// Delivery partners. Every handler also checks the assignment belongs to the caller.
// `:id` is the order id.
router.use("/delivery", requireDelivery);
router.get("/delivery/me", partnerMeEndpoint);
router.patch("/delivery/me/availability", partnerAvailabilityEndpoint);
router.get("/delivery/orders", listAssignedDeliveriesEndpoint);
router.get("/delivery/orders/:id", deliveryDetailEndpoint);
router.patch("/delivery/:id/accept", acceptDeliveryAssignmentEndpoint);
router.patch("/delivery/:id/decline", declineDeliveryEndpoint);
router.patch("/delivery/:id/pickup", pickupDeliveryEndpoint);
router.patch("/delivery/:id/out-for-delivery", outForDeliveryEndpoint);
router.patch("/delivery/:id/delivered", deliveredEndpoint);
router.patch("/delivery/:id/failed", failedDeliveryEndpoint);
router.patch("/delivery/:id/arrived", arrivedEndpoint);
router.patch("/delivery/:id/verify-otp", limiters.otpVerify, verifyOtpEndpoint);
router.post("/delivery/:id/resend-customer-otp", limiters.otp, resendCustomerOtpEndpoint);

// Customer: request delivery OTP for their own order.
// Note: ownership is verified inside the service.
router.get("/orders/:id/delivery-otp", authMiddleware, limiters.otp, requestOtpEndpoint);

// Admin: delivery partners and assignment.
router.use(["/admin/delivery-partners", "/admin/delivery-personnel"], requireAdmin, limiters.admin);
router.get("/admin/delivery-personnel", listDeliveryPersonnelEndpoint);
router.get("/admin/delivery-partners", adminListPartnersEndpoint);
router.post("/admin/delivery-partners", adminAddPartnerEndpoint);
router.get("/admin/delivery-partners/:id", adminGetPartnerEndpoint);
router.patch("/admin/delivery-partners/:id/status", adminPartnerStatusEndpoint);
router.patch("/admin/orders/:id/assign-delivery", requireAdmin, limiters.admin, assignDeliveryEndpoint);

export default router;
