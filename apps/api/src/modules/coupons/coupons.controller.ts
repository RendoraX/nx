import type { NextFunction, Request, Response } from "express";
import { createCoupon, deleteCoupon, getCoupon, listCoupons, previewCoupon, setCouponActive, updateCoupon } from "./coupons.service";

type Handler = (req: Request & { user?: any }, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req as any, res).catch(next);

export const validateCouponEndpoint = handle(async (req, res) =>
  res.status(200).json({ success: true, coupon: await previewCoupon(req.user.id, req.body?.code) }),
);

export const listCouponsEndpoint = handle(async (req, res) =>
  res.json({ success: true, coupons: await listCoupons({ status: req.query.status as string, q: req.query.q as string }) }),
);
export const getCouponEndpoint = handle(async (req, res) => res.json({ success: true, coupon: await getCoupon(String(req.params.id)) }));
export const createCouponEndpoint = handle(async (req, res) =>
  res.status(201).json({ success: true, coupon: await createCoupon(req.user.id, req.body) }),
);
export const updateCouponEndpoint = handle(async (req, res) =>
  res.json({ success: true, coupon: await updateCoupon(req.user.id, String(req.params.id), req.body) }),
);
export const setCouponStatusEndpoint = handle(async (req, res) =>
  res.json({ success: true, coupon: await setCouponActive(req.user.id, String(req.params.id), req.body?.isActive === true) }),
);
export const deleteCouponEndpoint = handle(async (req, res) =>
  res.json({ success: true, ...(await deleteCoupon(req.user.id, String(req.params.id))) }),
);
