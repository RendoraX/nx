import { randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

// Correlation ID: accept a well-formed upstream id (e.g. from nginx), otherwise generate one.
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers["x-request-id"];
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  const requestId = candidate && SAFE_ID.test(candidate) ? candidate : randomUUID();
  req.headers["x-request-id"] = requestId;
  res.setHeader("X-Request-Id", requestId);
  next();
}
