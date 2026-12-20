import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env.local") });

const { getRedis, closeRedis, warmUpRedis } = await import("./lib/redis");
await warmUpRedis();
const { expireUnpaidReservations } = await import("./jobs/expire-reservations");
const { assignWaitingOrders } = await import("./modules/delivery/assignment");
const { prisma } = await import("../../../packages/database/src/client");

/**
 * Background worker. Safe to run several replicas: each job takes a short Redis lock so a given
 * tick runs on one worker only.
 */
const jobs: Array<{ name: string; everySeconds: number; run: () => Promise<unknown> }> = [
  { name: "expire-reservations", everySeconds: 60, run: () => expireUnpaidReservations() },
  // Safety net: offers orders still awaiting a delivery partner (e.g. nobody was on duty).
  { name: "assign-waiting-orders", everySeconds: 60, run: () => assignWaitingOrders() },
];

async function withLock(name: string, ttlSeconds: number, fn: () => Promise<unknown>) {
  const redis = await getRedis();
  if (redis) {
    const ok = await redis.set(`lock:job:${name}`, String(process.pid), { NX: true, EX: ttlSeconds });
    if (!ok) return;
  }
  const started = Date.now();
  try {
    const result = await fn();
    console.log(JSON.stringify({ level: "info", message: "job_completed", job: name, durationMs: Date.now() - started, result }));
  } catch (error: any) {
    console.error(JSON.stringify({ level: "error", message: "job_failed", job: name, error: String(error?.message ?? error) }));
  }
}

const timers = jobs.map((job) => {
  const tick = () => withLock(job.name, Math.max(5, job.everySeconds - 5), job.run);
  void tick();
  return setInterval(tick, job.everySeconds * 1000);
});

console.log(JSON.stringify({ level: "info", message: "worker_started", jobs: jobs.map((j) => j.name) }));

async function shutdown() {
  timers.forEach(clearInterval);
  await Promise.allSettled([prisma.$disconnect(), closeRedis()]);
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
