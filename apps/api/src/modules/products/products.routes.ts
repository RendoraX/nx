import { Router } from "express";
import {
  createProductEndpoint,
  getProductBySlugEndpoint,
  getProductsEndpoint,
  getRelatedProductEndpoint
} from "./products.controller";
import upload from "../../utils/multer";
import { adminDeleteProduct } from "./products.admin";
import { requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";

const route = Router();

// Catalogue reads are public; every write is admin-only and authorised server-side.
route.post("/products", requireAdmin, limiters.admin, upload.array("images", 10), createProductEndpoint);
route.get("/products", getProductsEndpoint);
route.get("/products/:slug", getProductBySlugEndpoint);
// Legacy delete path used by the admin app: archives products that have orders.
route.delete("/products/:id", requireAdmin, limiters.admin, (req: any, res, next) =>
  adminDeleteProduct(req.user.id, String(req.params.id)).then((r) => res.json({ success: true, ...r })).catch(next),
);
route.get("/products/related/:catid", getRelatedProductEndpoint);

export default route;
