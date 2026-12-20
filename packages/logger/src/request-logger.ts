import { logger } from "./logger";

export function requestLogger(req: any, _res: any, next: any) {
  const requestId = req.headers["x-request-id"];
  // Log the path only: query strings can carry tokens or personal data.
  const path = String(req.originalUrl ?? "").split("?")[0];
  req.requestId = requestId;
  const startedAt = Date.now();

  logger.info("incoming_request", { requestId, method: req.method, path, userId: req.user?.id });

  _res.on("finish", () => {
    logger.info("request_completed", {
      requestId,
      method: req.method,
      path,
      statusCode: _res.statusCode,
      durationMs: Date.now() - startedAt,
      userId: req.user?.id,
    });
  });

  next();
}
