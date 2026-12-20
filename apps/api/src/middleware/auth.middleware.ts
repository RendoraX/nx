import { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../../../../packages/auth/src/jwt";
import { prisma } from "../../../../packages/database/src/client";
import { clearAuthCookies } from "../utils/auth.cookies";

export type Role = "USER" | "ADMIN" | "DELIVERY" | "SUPER_ADMIN";

export interface AuthUser {
  id: string;
  identifier: string;
  sid: string;
  role: Role;
  email?: string;
}

export interface AuthRequest extends Request {
  user?: any;
  session?: any;
}

function deny(res: Response, code: string, message: string, clear = false) {
  if (clear) clearAuthCookies(res);
  return res.status(401).json({ success: false, code, message });
}

/**
 * Authenticates the request from the httpOnly access-token cookie.
 * The session row is checked on every request (so logout / revoke take effect immediately) and
 * the user's role is read from the database, never trusted from the token alone.
 */
export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction) {
  const accessToken = req.cookies?.accessToken;
  if (!accessToken) {
    return deny(res, "ACCESS_TOKEN_MISSING", "Authentication required.");
  }

  let payload: any;
  try {
    payload = verifyAccessToken(accessToken);
  } catch {
    return deny(res, "ACCESS_TOKEN_INVALID", "Access token expired.");
  }

  const userIdFromToken = payload?.id || payload?.identifier || payload?.sub;
  if (!payload?.sid || !userIdFromToken) {
    return deny(res, "TOKEN_PAYLOAD_INVALID", "Invalid token payload.", true);
  }

  try {
    const session = await prisma.session.findUnique({
      where: { id: String(payload.sid) },
      include: { user: { select: { id: true, role: true, email: true, isVerified: true, isActive: true } } },
    });

    if (!session) return deny(res, "SESSION_NOT_FOUND", "Session not found.", true);
    if (session.revoked) return deny(res, "SESSION_REVOKED", "Session revoked.", true);
    if (session.expiresAt.getTime() <= Date.now()) return deny(res, "SESSION_EXPIRED", "Session expired.", true);
    if (String(session.userId) !== String(userIdFromToken)) {
      return deny(res, "USER_MISMATCH", "Invalid session.", true);
    }

    if (!(session as any).user.isActive) {
      return res.status(403).json({ success: false, code: "ACCOUNT_DISABLED", message: "This account has been disabled." });
    }

    const { user, ...sessionRow } = session as any;
    req.user = {
      id: user.id,
      identifier: user.id,
      sid: session.id,
      role: user.role,
      email: user.email,
    } satisfies AuthUser;
    req.session = sessionRow;
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Role gate. Runs authMiddleware first when it has not run yet, so it is safe to use on its own.
 */
export function requireRole(...roles: Role[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    const check = () => {
      if (!req.user) return deny(res, "UNAUTHORIZED", "Authentication required.");
      if (!roles.includes(req.user.role)) {
        return res.status(403).json({ success: false, code: "FORBIDDEN", message: "This action is restricted." });
      }
      return next();
    };
    if (req.user) return check();
    return authMiddleware(req, res, (err?: any) => (err ? next(err) : check()));
  };
}

export const requireAdmin = requireRole("ADMIN", "SUPER_ADMIN");
export const requireDelivery = requireRole("DELIVERY");
