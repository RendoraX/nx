import type { NextFunction, Request, Response } from "express";
import {
  acceptDeliveryAssignment,
  declineDeliveryAssignment,
  getPartnerForAdmin,
  getPartnerProfile,
  listPartners,
  promoteToPartner,
  setAvailability,
  setPartnerActive,
  assignDeliveryToOrder,
  getDeliveryDetail,
  listAssignedDeliveries,
  listDeliveryPersonnel,
  markDelivered,
  markFailedAttempt,
  markOutForDelivery,
  markPickedUp,
  markArrived,
  requestDeliveryOtp,
  verifyDeliveryOtp,
  resendCustomerOtp,
} from "./delivery.service";

interface AuthRequest extends Request {
  user?: { id: string };
}
type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => fn(req, res).catch(next);

export const listAssignedDeliveriesEndpoint = handle(async (req, res) => {
  const scope = ["requests", "active", "completed", "cancelled", "history"].includes(String(req.query.scope))
    ? (String(req.query.scope) as any)
    : "all";
  const deliveries = await listAssignedDeliveries(req.user!.id, scope);
  return res.status(200).json({ deliveries, success: true });
});

export const deliveryDetailEndpoint = handle(async (req, res) => {
  const delivery = await getDeliveryDetail(req.user!.id, String(req.params.id));
  return res.status(200).json({ delivery, success: true });
});

export const acceptDeliveryAssignmentEndpoint = handle(async (req, res) =>
  res.status(200).json(await acceptDeliveryAssignment(req.user!.id, String(req.params.id))),
);
export const pickupDeliveryEndpoint = handle(async (req, res) =>
  res.status(200).json(await markPickedUp(req.user!.id, String(req.params.id))),
);
export const outForDeliveryEndpoint = handle(async (req, res) =>
  res.status(200).json(await markOutForDelivery(req.user!.id, String(req.params.id))),
);
export const deliveredEndpoint = handle(async (req, res) =>
  res.status(200).json(await markDelivered(req.user!.id, String(req.params.id), req.body?.note)),
);
export const failedDeliveryEndpoint = handle(async (req, res) =>
  res.status(200).json(await markFailedAttempt(req.user!.id, String(req.params.id), String(req.body?.reason ?? ""), req.body?.note)),
);

export const assignDeliveryEndpoint = handle(async (req, res) =>
  res.status(200).json(await assignDeliveryToOrder(req.user!.id, String(req.params.id), String(req.body?.deliveryBoyId ?? ""))),
);

export const listDeliveryPersonnelEndpoint = handle(async (_req, res) =>
  res.status(200).json({ personnel: await listDeliveryPersonnel(), success: true }),
);

export const declineDeliveryEndpoint = handle(async (req, res) =>
  res.status(200).json(await declineDeliveryAssignment(req.user!.id, String(req.params.id), req.body?.reason)),
);

export const partnerMeEndpoint = handle(async (req, res) =>
  res.status(200).json({ success: true, profile: await getPartnerProfile(req.user!.id) }),
);
export const partnerAvailabilityEndpoint = handle(async (req, res) =>
  res.status(200).json({ success: true, ...(await setAvailability(req.user!.id, req.body?.isAvailable === true)) }),
);

export const adminListPartnersEndpoint = handle(async (req, res) =>
  res.json({ success: true, partners: await listPartners({ q: req.query.q as string, status: req.query.status as string }) }),
);
export const adminGetPartnerEndpoint = handle(async (req, res) =>
  res.json({ success: true, partner: await getPartnerForAdmin(String(req.params.id)) }),
);
export const adminAddPartnerEndpoint = handle(async (req, res) =>
  res.status(201).json({ success: true, partner: await promoteToPartner(req.user!.id, req.body?.email) }),
);
export const adminPartnerStatusEndpoint = handle(async (req, res) =>
  res.json({ success: true, partner: await setPartnerActive(req.user!.id, String(req.params.id), req.body?.isActive === true) }),
);


export const arrivedEndpoint = handle(async (req, res) =>
  res.status(200).json(await markArrived(req.user!.id, String(req.params.id))),
);

// Customer requests their OTP (must be authenticated as the order owner – enforced in service)
export const requestOtpEndpoint = handle(async (req, res) =>
  res.status(200).json(await requestDeliveryOtp(req.user!.id, String(req.params.id))),
);

// Delivery partner verifies OTP
export const verifyOtpEndpoint = handle(async (req, res) =>
  res.status(200).json(await verifyDeliveryOtp(req.user!.id, String(req.params.id), String(req.body?.otp ?? ""))),
);

export const resendCustomerOtpEndpoint = handle(async (req, res) =>
  res.status(200).json(await resendCustomerOtp(req.user!.id, String(req.params.id))),
);
