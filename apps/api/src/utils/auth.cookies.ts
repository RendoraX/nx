import type { CookieOptions, Response } from "express";
import { runtime } from "../config/runtime";

function baseOptions(): CookieOptions {
  const sameSite = runtime.cookieSameSite;
  return {
    httpOnly: true,
    // SameSite=None requires Secure; always Secure in production.
    secure: runtime.isProd || sameSite === "none",
    sameSite,
    path: "/",
    domain: runtime.cookieDomain,
  };
}

export function setAuthCookies(res: Response, tokens: { accessToken: string; refreshToken: string }) {
  res.cookie("accessToken", tokens.accessToken, {
    ...baseOptions(),
    maxAge: runtime.accessTokenTtlSeconds * 1000,
  });
  res.cookie("refreshToken", tokens.refreshToken, {
    ...baseOptions(),
    // The refresh token is only ever needed by the auth endpoints.
    path: "/api/auth",
    maxAge: runtime.refreshTokenTtlSeconds * 1000,
  });
  return res;
}

export function clearAuthCookies(res: Response) {
  const options = baseOptions();
  res.clearCookie("accessToken", options);
  res.clearCookie("refreshToken", { ...options, path: "/api/auth" });
  // Legacy cookie that used path "/" before this change.
  res.clearCookie("refreshToken", options);
  return res;
}
