import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { runtime } from "../config/runtime";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "ERROR",
  ) {
    super(message);
  }
}

export const badRequest = (msg: string, code = "BAD_REQUEST") => new HttpError(400, msg, code);
export const notFound = (msg = "Not found", code = "NOT_FOUND") => new HttpError(404, msg, code);
export const forbidden = (msg = "Forbidden", code = "FORBIDDEN") => new HttpError(403, msg, code);
export const conflict = (msg: string, code = "CONFLICT") => new HttpError(409, msg, code);

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ success: false, code: "ROUTE_NOT_FOUND", message: "Route not found." });
}

// Final error handler: never leaks stack traces or internal messages for unexpected errors.
export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
  const requestId = req.headers["x-request-id"];

  if (err?.type === "entity.too.large") {
    return res.status(413).json({ success: false, code: "PAYLOAD_TOO_LARGE", message: "Request body too large." });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, code: "INVALID_JSON", message: "Malformed JSON body." });
  }
  if (err?.name === "MulterError") {
    const msg = err.code === "LIMIT_FILE_SIZE" ? "Each image must be 5 MB or smaller." : "Too many or invalid files.";
    return res.status(400).json({ success: false, code: "UPLOAD_REJECTED", message: msg, error: msg });
  }
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      code: "VALIDATION_ERROR",
      message: err.issues[0]?.message ?? "Invalid request.",
      error: err.issues[0]?.message ?? "Invalid request.",
      issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    });
  }
  if (err instanceof HttpError) {
    // `error` duplicates `message` for older frontend code that reads response.data.error.
    return res.status(err.status).json({ success: false, code: err.code, message: err.message, error: err.message });
  }

  const dbProblem = classifyDatabaseError(err);
  if (dbProblem) {
    console.error(
      JSON.stringify({
        level: "error",
        message: dbProblem.log,
        requestId,
        method: req.method,
        path: req.path,
        error: String(err?.message ?? err).slice(0, 500),
        hint: dbProblem.hint,
      }),
    );
    return res.status(503).json({
      success: false,
      code: dbProblem.code,
      message: "The service is temporarily unavailable. Please try again in a moment.",
      requestId,
    });
  }

  console.error(
    JSON.stringify({
      level: "error",
      message: "unhandled_error",
      requestId,
      method: req.method,
      path: req.path,
      error: String(err?.message ?? err),
      stack: runtime.isProd ? undefined : err?.stack,
    }),
  );
  return res.status(500).json({
    success: false,
    code: "INTERNAL_ERROR",
    message: "Something went wrong. Please try again.",
    requestId,
  });
}

/** Database outages and an out-of-date schema are operational problems: answer 503 with a clear server-side hint. */
function classifyDatabaseError(err: any): { code: string; log: string; hint: string } | null {
  const msg = String(err?.message ?? "");
  const code = err?.code ?? err?.cause?.code;
  if (code === "P2022" || code === "P2021" || /does not exist in the current database/i.test(msg)) {
    return {
      code: "SERVICE_UNAVAILABLE",
      log: "db_schema_outdated",
      hint: "Database migrations are not applied. Run: cd packages/database && pnpm exec prisma migrate deploy",
    };
  }
  if (
    code === "P1001" || code === "P1002" || code === "P1017" || code === "ECONNREFUSED" || code === "ETIMEDOUT" ||
    /connection (terminated|timeout)|timeout exceeded when trying to connect|Can't reach database server|ECONNREFUSED/i.test(msg)
  ) {
    return {
      code: "SERVICE_UNAVAILABLE",
      log: "db_unreachable",
      hint: "Could not connect to the database. Check DATABASE_URL, network/VPN, and that the database is running.",
    };
  }
  return null;
}

// Matches internal error text that must never reach a client (ORM/driver errors, paths, stacks).
const INTERNAL_ERROR_TEXT = /prisma|invalid `|ECONN|ENOENT|ETIMEDOUT|P\d{4}|\bat .+\.(ts|js):\d+|\n/i;

/**
 * Defence in depth for older controllers that answer `res.status(4xx).json({ message: error.message })`.
 * If such a response carries internal error text (e.g. a Prisma connection error), it is replaced
 * by a generic message and logged server-side instead.
 */
export function sanitizeErrorResponses(req: Request, res: Response, next: NextFunction) {
  const original = res.json.bind(res);
  res.json = (body?: any) => {
    if (res.statusCode >= 400 && body && typeof body === "object") {
      const texts = [body.message, body.error, body.error?.message].filter((v) => typeof v === "string") as string[];
      if (texts.some((t) => INTERNAL_ERROR_TEXT.test(t))) {
        console.error(
          JSON.stringify({
            level: "error",
            message: "internal_error_redacted",
            requestId: req.headers["x-request-id"],
            path: req.path,
            error: texts.join(" | ").slice(0, 2000),
          }),
        );
        if (res.statusCode < 500) res.status(500);
        return original({
          success: false,
          code: "INTERNAL_ERROR",
          message: "Something went wrong. Please try again.",
          requestId: req.headers["x-request-id"],
        });
      }
    }
    return original(body);
  };
  next();
}
