import { createClient } from "redis";
import { runtime } from "../config/runtime";

type Client = ReturnType<typeof createClient>;

let client: Client | null = null;
let started = false;
let lastErrorLog = 0;

function logError(err: unknown) {
  const now = Date.now();
  if (now - lastErrorLog > 30_000) {
    lastErrorLog = now;
    console.error(JSON.stringify({ level: "error", message: "redis_error", error: String((err as any)?.message ?? err) }));
  }
}

function start() {
  if (started || !runtime.redisUrl) return;
  started = true;
  client = createClient({
    url: runtime.redisUrl,
    // Fail fast instead of queueing commands while disconnected: callers degrade gracefully.
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 2000,
      reconnectStrategy: (retries) => Math.min(250 * 2 ** Math.min(retries, 5), 5000),
    },
  });
  client.on("error", logError);
  client.connect().catch(logError);
}

/**
 * Returns the shared Redis client when it is connected, otherwise null — immediately, never
 * waiting on a reconnect. Callers must degrade gracefully on null (rate limits fall back to
 * per-process memory, idempotency and OTP expiry checks are skipped), so a Redis outage
 * cannot stall or take down the shop. The client keeps reconnecting in the background.
 */
export async function getRedis(waitMs = 0): Promise<Client | null> {
  if (!runtime.redisUrl) return null;
  start();
  if (client?.isReady) return client;
  if (waitMs > 0) {
    const deadline = Date.now() + waitMs;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
      if (client?.isReady) return client;
    }
  }
  return null;
}

/** Wait briefly for the first connection at boot (so the first requests use Redis). */
export async function warmUpRedis(timeoutMs = 2000) {
  return getRedis(timeoutMs);
}

export async function closeRedis() {
  if (client?.isOpen) {
    await client.quit().catch(() => client?.disconnect().catch(() => undefined));
  }
}
