import { Request, Response, NextFunction } from "express";
import {
  forgotPassword,
  getAllSession,
  getMeByUserId,
  login,
  logout,
  logoutAll,
  refreshTokenRotate,
  register,
  resendVerification,
  resetPassword,
  revokeSession,
  updatePassword,
  verificationToken,
} from "./auth.service";
import { registerSchema } from "./auth.schema";
import { registerDTO } from "./auth.types";
import { clearAuthCookies, setAuthCookies } from "../../utils/auth.cookies";

type Handler = (req: Request, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

const meta = (req: Request) => ({
  ipAddress: req.ip ?? "",
  userAgent: String(req.headers["user-agent"] ?? ""),
});

export const registerEndpoint = handle(async (req, res) => {
  const data = registerSchema().parse(req.body);
  await register(data as registerDTO);
  // Identical response whether or not the email already existed (no account enumeration).
  return res.status(200).json({
    success: true,
    message: "If this email can be registered, a verification code has been sent.",
  });
});

export const resendVerificationEndpoint = handle(async (req, res) => {
  await resendVerification({ email: req.body?.email });
  return res.status(200).json({ success: true, message: "If the account needs verification, a new code was sent." });
});

export const verificationTokenEndpoint = handle(async (req, res) => {
  const tokens = await verificationToken({
    token: String(req.body?.token ?? ""),
    email: req.body?.email,
    ...meta(req),
  });
  setAuthCookies(res, tokens);
  return res.status(200).json({ success: true, message: "User verified successfully." });
});

export const loginEndpoint = handle(async (req, res) => {
  const tokens = await login({ email: req.body?.email, password: req.body?.password, ...meta(req) });
  setAuthCookies(res, tokens);
  return res.status(200).json({ success: true, message: "User logged in successfully." });
});

export const logoutEndpoint = handle(async (req, res) => {
  await logout({ refreshToken: req.cookies?.refreshToken, accessToken: req.cookies?.accessToken });
  clearAuthCookies(res);
  return res.status(200).json({ success: true, message: "User logged out successfully." });
});

// Requires authMiddleware.
export const logoutAllDevicesEndpoint = handle(async (req, res) => {
  await logoutAll((req as any).user.id);
  clearAuthCookies(res);
  return res.status(200).json({ success: true, message: "Logged out from all devices." });
});

export const forgotPasswordInitEndpoint = handle(async (req, res) => {
  await forgotPassword({ email: req.body?.email } as any);
  return res.status(200).json({ success: true, message: "If an account exists, a reset link has been sent." });
});

export const resetPasswordEndpoint = handle(async (req, res) => {
  await resetPassword({ token: req.body?.token, password: req.body?.password } as any);
  clearAuthCookies(res);
  return res.status(200).json({ success: true, sucess: true, message: "Password changed successfully." });
});

export const rotateRefreshTokenEndpoint = handle(async (req, res) => {
  try {
    const tokens = await refreshTokenRotate({ refreshToken: req.cookies?.refreshToken });
    setAuthCookies(res, { accessToken: tokens.newAccessToken, refreshToken: tokens.newRefreshTokenString });
    return res.status(200).json({ success: true, message: "Token rotated successfully." });
  } catch (error) {
    clearAuthCookies(res);
    throw error;
  }
});

// Requires authMiddleware.
export const meEndpoint = handle(async (req, res) => {
  const user = await getMeByUserId((req as any).user.id, (req as any).user.sid);
  if (!user) {
    clearAuthCookies(res);
    return res.status(401).json({ success: false, message: "Session is no longer valid." });
  }
  return res.status(200).json({ success: true, message: "User fetched successfully.", user });
});

/**
 * "Who am I?" for page loads. Always 200: `user` is null for visitors. If the access token has
 * expired but the refresh token is still valid, the tokens are rotated here so the user stays
 * signed in. Role and status always come from the database.
 */
export const sessionEndpoint = handle(async (req, res) => {
  const { verifyAccessToken } = await import("../../../../../packages/auth/src/jwt");
  const { prisma } = await import("../../../../../packages/database/src/client");
  res.setHeader("Cache-Control", "no-store");

  const fromAccess = async () => {
    const token = req.cookies?.accessToken;
    if (!token) return null;
    try {
      const claims: any = verifyAccessToken(token);
      const s = await prisma.session.findUnique({ where: { id: String(claims.sid) }, include: { user: { select: { id: true, isActive: true } } } });
      if (!s || s.revoked || s.expiresAt.getTime() <= Date.now() || !s.user.isActive || s.userId !== (claims.id ?? claims.identifier)) return null;
      return { userId: s.userId, sid: s.id };
    } catch {
      return null;
    }
  };

  let who = await fromAccess();
  if (!who && req.cookies?.refreshToken) {
    try {
      const tokens = await refreshTokenRotate({ refreshToken: req.cookies.refreshToken });
      setAuthCookies(res, { accessToken: tokens.newAccessToken, refreshToken: tokens.newRefreshTokenString });
      const claims: any = verifyAccessToken(tokens.newAccessToken);
      who = { userId: claims.id, sid: claims.sid };
    } catch {
      clearAuthCookies(res);
    }
  }
  if (!who) return res.status(200).json({ success: true, user: null });
  const user = await getMeByUserId(who.userId, who.sid);
  return res.status(200).json({ success: true, user });
});

export const getAllSessionEndpoint = handle(async (req, res) => {
  const sessions = await getAllSession((req as any).user.id);
  return res.status(200).json({ success: true, message: "Sessions fetched successfully.", sessions });
});

export const sessionRevokeEndpoint = handle(async (req, res) => {
  await revokeSession({ userId: (req as any).user.id, sessionId: String(req.params.sessionId) });
  return res.status(200).json({ success: true, message: "Session revoked successfully." });
});

/** Sign out every other device; keeps the current session. */
export const revokeOtherSessionsEndpoint = handle(async (req, res) => {
  const { prisma } = await import("../../../../../packages/database/src/client");
  const user = (req as any).user;
  const result = await prisma.session.updateMany({
    where: { userId: user.id, id: { not: user.sid }, revoked: false },
    data: { revoked: true },
  });
  return res.status(200).json({ success: true, message: "Other devices signed out.", revoked: result.count });
});

export const updatePasswordEndpoint = handle(async (req, res) => {
  await updatePassword({
    id: (req as any).user.id,
    sid: (req as any).user.sid,
    currentPassword: req.body?.currentPassword,
    password: req.body?.password,
  });
  return res.status(200).json({ success: true, message: "Password updated successfully." });
});
