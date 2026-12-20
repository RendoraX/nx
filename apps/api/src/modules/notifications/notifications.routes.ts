import { Router } from "express";
import { authMiddleware } from "../../middleware/auth.middleware";
import { registerTokenEndpoint, unregisterTokenEndpoint, unregisterAllEndpoint } from "./notifications.controller";

const router = Router();

// All authenticated users (customers, delivery partners, admins) can register their device.
router.post("/notifications/device-token", authMiddleware, registerTokenEndpoint);
router.delete("/notifications/device-token", authMiddleware, unregisterTokenEndpoint);
router.delete("/notifications/device-tokens", authMiddleware, unregisterAllEndpoint);

export default router;
