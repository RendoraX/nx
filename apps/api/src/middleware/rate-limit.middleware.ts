import type { NextFunction, Request, Response } from "express";
import { getRedis } from "../lib/redis";
import { runtime } from "../config/runtime";

/**
 * Fixed-window rate limiter backed by Redis so limits are shared across API instances.
 * Falls back to a per-process memory window if Redis is unavailable (logged), so a Redis
 * outage degrades protection rather than taking the shop down.
 */

interface LimitOptions {
  name: string;
  windowSeconds: number;
  max: number;
  // Build the identity being limited. Defaults to client IP.
  key?: (req: Request) => string | undefined;
}

const memory = new Map<string, { count: number; resetAt: number }>();

function memoryHit(key: string, windowSeconds: number) {
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    const fresh = { count: 1, resetAt: now + windowSeconds * 1000 };
    memory.set(key, fresh);
    if (memory.size > 50_000) {
      for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
    }
    return fresh;
  }
  entry.count += 1;
  return entry;
}

async function hit(key: string, windowSeconds: number): Promise<{ count: number; ttl: number }> {
  const redis = await getRedis();
  if (redis) {
    try {
      const results = await redis.multi().incr(key).expire(key, windowSeconds, "NX").ttl(key).exec();
      const count = Number(results[0]);
      const ttl = Number(results[2]);
      return { count, ttl: ttl > 0 ? ttl : windowSeconds };
    } catch {
      // fall through to memory
    }
  }
  const entry = memoryHit(key, windowSeconds);
  return { count: entry.count, ttl: Math.ceil((entry.resetAt - Date.now()) / 1000) };
}

export function rateLimit(opts: LimitOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (process.env.RATE_LIMIT_DISABLED === "true" && !runtime.isProd) return next();
    try {
      const identity = (opts.key?.(req) ?? req.ip ?? "unknown").toLowerCase();
      const key = `rl:${opts.name}:${identity}`;
      const { count, ttl } = await hit(key, opts.windowSeconds);
      const remaining = Math.max(0, opts.max - count);
      res.setHeader("RateLimit-Limit", String(opts.max));
      res.setHeader("RateLimit-Remaining", String(remaining));
      res.setHeader("RateLimit-Reset", String(ttl));
      if (count > opts.max) {
        res.setHeader("Retry-After", String(ttl));
        console.warn(
          JSON.stringify({
            level: "warn",
            message: "rate_limit_exceeded",
            limiter: opts.name,
            ip: req.ip,
            path: req.path,
            requestId: req.headers["x-request-id"],
          }),
        );
        return res.status(429).json({
          success: false,
          code: "RATE_LIMITED",
          message: "Too many requests. Please try again later.",
        });
      }
      return next();
    } catch {
      return next();
    }
  };
}

const emailKey = (req: Request) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  return `${req.ip}|${email}`;
};
const userKey = (req: Request) => (req as any).user?.id ?? req.ip;

// Limits per endpoint category. Tune via code review, not env, so they are visible in git.
export const limiters = {
  general: rateLimit({ name: "general", windowSeconds: 60, max: 300 }),
  login: rateLimit({ name: "login", windowSeconds: 15 * 60, max: 10, key: emailKey }),
  loginIp: rateLimit({ name: "login-ip", windowSeconds: 15 * 60, max: 50 }),
  register: rateLimit({ name: "register", windowSeconds: 60 * 60, max: 10 }),
  passwordReset: rateLimit({ name: "pwreset", windowSeconds: 60 * 60, max: 5, key: emailKey }),
  verification: rateLimit({ name: "verify", windowSeconds: 15 * 60, max: 10 }),
  refresh: rateLimit({ name: "refresh", windowSeconds: 60, max: 30 }),
  search: rateLimit({ name: "search", windowSeconds: 60, max: 120 }),
  cart: rateLimit({ name: "cart", windowSeconds: 60, max: 60, key: userKey }),
  checkout: rateLimit({ name: "checkout", windowSeconds: 10 * 60, max: 10, key: userKey }),
  payment: rateLimit({ name: "payment", windowSeconds: 10 * 60, max: 20, key: userKey }),
  coupon: rateLimit({ name: "coupon", windowSeconds: 10 * 60, max: 20, key: userKey }),
  admin: rateLimit({ name: "admin", windowSeconds: 60, max: 240, key: userKey }),
  otp: rateLimit({ name: "otp", windowSeconds: 10 * 60, max: 10, key: userKey }),
  otpVerify: rateLimit({ name: "otp-verify", windowSeconds: 10 * 60, max: 15, key: userKey }),
};
