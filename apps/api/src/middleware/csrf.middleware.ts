import type { NextFunction, Request, Response } from "express";
import { runtime } from "../config/runtime";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF protection for cookie-authenticated requests.
 *
 * Auth cookies are SameSite=None in production (web and API are on different sites), so the
 * browser would attach them to cross-site form posts. Every state-changing request must therefore
 * carry an Origin (or Referer) header from the explicit allow-list. Browsers always send Origin on
 * cross-origin POST/PUT/PATCH/DELETE and attackers cannot forge it from a victim's browser.
 *
 * Requests without any cookies (server-to-server, e.g. payment webhooks) are not CSRF-relevant
 * and pass through; they are authenticated by their own signature.
 */
export function csrfOriginCheck(req: Request, res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();

  const hasAuthCookie = Boolean(req.cookies?.accessToken || req.cookies?.refreshToken);
  if (!hasAuthCookie) return next();

  const origin = req.headers.origin ?? originFromReferer(req.headers.referer);
  if (origin && runtime.corsOrigins.includes(origin)) return next();

  return res.status(403).json({
    success: false,
    code: "CSRF_ORIGIN_REJECTED",
    message: "Request origin not allowed.",
  });
}

function originFromReferer(referer?: string) {
  if (!referer) return undefined;
  try {
    return new URL(referer).origin;
  } catch {
    return undefined;
  }
}
