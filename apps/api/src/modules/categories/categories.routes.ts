import { Router } from "express";
import { allCategoryEndpoint, categoryAddEndpoint, categoryDeleteEndpoint, categoryUpdateEndpoint } from "./categories.controller";
import { requireAdmin } from "../../middleware/auth.middleware";
import { limiters } from "../../middleware/rate-limit.middleware";

const router = Router();

// Category list is public catalogue data; changes are admin-only.
router.get("/cat", allCategoryEndpoint);
router.post("/cat", requireAdmin, limiters.admin, categoryAddEndpoint);
router.patch("/cat/update", requireAdmin, limiters.admin, categoryUpdateEndpoint);
router.delete("/cat/delete", requireAdmin, limiters.admin, categoryDeleteEndpoint);
export default router;
