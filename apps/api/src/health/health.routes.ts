import { Router } from "express";
import { prisma } from "../../../../packages/database/src/client";
import { getRedis } from "../lib/redis";
import { schemaState } from "../lib/startup-checks";

const router = Router();

let shuttingDown = false;
export function markShuttingDown() {
  shuttingDown = true;
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("timeout")), ms))]);
}

async function checkDatabase() {
  const started = Date.now();
  try {
    await withTimeout(prisma.$queryRaw`SELECT 1`, 2000);
    return { status: "up", latencyMs: Date.now() - started };
  } catch (e: any) {
    return { status: "down", error: e?.message === "timeout" ? "timeout" : "unreachable" };
  }
}

async function checkRedis() {
  if (!process.env.REDIS_URL) return { status: "not_configured" };
  const started = Date.now();
  try {
    const redis = await getRedis(500);
    if (!redis) return { status: "down", error: "unreachable" };
    await withTimeout(redis.ping(), 1000);
    return { status: "up", latencyMs: Date.now() - started };
  } catch {
    return { status: "down", error: "unreachable" };
  }
}

// Liveness: the process is running. Never touches dependencies (so a DB blip doesn't restart pods).
router.get(["/health", "/health/live", "/api/health"], (_req, res) => {
  res.status(200).json({ status: "ok", uptimeSeconds: Math.round(process.uptime()) });
});

// Readiness: can this instance serve traffic? Used by the load balancer / orchestrator.
router.get(["/health/ready", "/api/health/ready"], async (_req, res) => {
  const [database, redis] = await Promise.all([checkDatabase(), checkRedis()]);
  // Only the database gates readiness. The API degrades gracefully without Redis (rate limits
  // fall back to per-instance memory), so a Redis outage must not pull every instance out of
  // the load balancer. Redis status is still reported for monitoring/alerting.
  const migrations = { pending: schemaState.pending, ...(schemaState.error ? { error: schemaState.error } : {}) };
  const ready = !shuttingDown && database.status === "up" && schemaState.pending.length === 0;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "not_ready",
    shuttingDown,
    checks: { database, redis, migrations },
  });
});

export default router;
