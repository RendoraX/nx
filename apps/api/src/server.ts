import dotenv from "dotenv";
import path from "path";

// Local development reads the repo-root .env.local; in production the platform injects env vars.
dotenv.config({ path: path.resolve(process.cwd(), "../../.env.local") });

const { assertProductionConfig, runtime } = await import("./config/runtime");
assertProductionConfig();

const { createApp } = await import("./app");
const { markShuttingDown } = await import("./health/health.routes");
const { closeRedis, warmUpRedis } = await import("./lib/redis");
const { prisma } = await import("../../../packages/database/src/client");

await warmUpRedis();
const { runStartupChecks } = await import("./lib/startup-checks");
await runStartupChecks().catch(() => undefined);
const app = createApp();

const server = app.listen(runtime.port, () => {
  console.log(JSON.stringify({ level: "info", message: "api_started", port: runtime.port, env: process.env.NODE_ENV }));
});

// Keep-alive longer than the load balancer's idle timeout to avoid 502s on reused connections.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(JSON.stringify({ level: "info", message: "shutdown_started", signal }));
  // 1. Fail readiness so the load balancer stops routing new requests here.
  markShuttingDown();
  // 2. Give the LB a moment to notice, then stop accepting and drain in-flight requests.
  const drainDelay = Number(process.env.SHUTDOWN_DRAIN_MS ?? 5000);
  setTimeout(() => {
    server.close(async () => {
      await Promise.allSettled([prisma.$disconnect(), closeRedis()]);
      console.log(JSON.stringify({ level: "info", message: "shutdown_complete" }));
      process.exit(0);
    });
    server.closeIdleConnections?.();
  }, drainDelay);
  // Hard stop if draining hangs.
  setTimeout(() => process.exit(1), drainDelay + 25_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => {
  console.error(JSON.stringify({ level: "error", message: "unhandled_rejection", error: String(reason) }));
});
