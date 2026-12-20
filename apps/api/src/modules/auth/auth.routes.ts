import { Router } from "express";
import {
  forgotPasswordInitEndpoint,
  getAllSessionEndpoint,
  loginEndpoint,
  logoutAllDevicesEndpoint,
  logoutEndpoint,
  meEndpoint,
  registerEndpoint,
  resendVerificationEndpoint,
  resetPasswordEndpoint,
  rotateRefreshTokenEndpoint,
  sessionEndpoint,
  revokeOtherSessionsEndpoint,
  sessionRevokeEndpoint,
  updatePasswordEndpoint,
  verificationTokenEndpoint,
} from "./auth.controller";
import { authMiddleware } from "../../middleware/auth.middleware";

// Rate limits for these routes are applied in app.ts.
const router = Router();

router.post("/login", loginEndpoint);
router.post("/register", registerEndpoint);
router.post("/resend-verification", resendVerificationEndpoint);
router.post("/forgot-pass", forgotPasswordInitEndpoint);
router.post("/verify-email", verificationTokenEndpoint);
router.post("/reset-pass", resetPasswordEndpoint);
router.post("/logout", logoutEndpoint);
router.post("/logout-all", authMiddleware, logoutAllDevicesEndpoint);
router.post("/rt-token", rotateRefreshTokenEndpoint);

router.get("/me", authMiddleware, meEndpoint);
router.get("/session", sessionEndpoint);
router.get("/account/sessions", authMiddleware, getAllSessionEndpoint);
// Must be registered before the :sessionId route.
router.post("/account/sessions/revoke-others", authMiddleware, revokeOtherSessionsEndpoint);
router.post("/account/sessions/:sessionId/revoke", authMiddleware, sessionRevokeEndpoint);
router.put("/account/cred/update", authMiddleware, updatePasswordEndpoint);

export default router;
