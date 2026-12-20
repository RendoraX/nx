import type { Request } from "express";
import { getRedis } from "./redis";
import { HttpError } from "../middleware/error.middleware";

const TTL_SECONDS = 24 * 60 * 60;
const KEY_RE = /^[A-Za-z0-9_-]{8,128}$/;

/**
 * Idempotency for important POSTs (order creation, payment order creation).
 * If the client sends `Idempotency-Key`, the first successful response is stored in Redis and
 * replayed for retries with the same key; a concurrent duplicate gets 409.
 * Without the header (or without Redis) the handler simply runs; the order flow additionally
 * relies on database locking so duplicates are still prevented.
 */
export async function withIdempotency<T extends { status: number; body: unknown }>(
  req: Request,
  scope: string,
  run: () => Promise<T>,
): Promise<T> {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key) return run();
  if (!KEY_RE.test(key)) throw new HttpError(400, "Invalid Idempotency-Key header.", "INVALID_IDEMPOTENCY_KEY");

  const redis = await getRedis();
  if (!redis) return run();

  const redisKey = `idem:${scope}:${key}`;
  const claimed = await redis.set(redisKey, JSON.stringify({ state: "processing" }), { NX: true, EX: 120 });
  if (!claimed) {
    const existing = await redis.get(redisKey);
    const parsed = existing ? JSON.parse(existing) : null;
    if (parsed?.state === "done") return parsed.result as T;
    throw new HttpError(409, "This request is already being processed.", "IDEMPOTENCY_IN_PROGRESS");
  }

  try {
    const result = await run();
    await redis.set(redisKey, JSON.stringify({ state: "done", result }), { EX: TTL_SECONDS });
    return result;
  } catch (error) {
    // Allow the client to retry after a failure.
    await redis.del(redisKey).catch(() => undefined);
    throw error;
  }
}
