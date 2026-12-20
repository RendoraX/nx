
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import dotenv from "dotenv";
import path from "path";
import { PrismaClient } from "../generated/client/client";

const rootEnvPath = path.resolve(process.cwd(), "../../.env.local");

dotenv.config({
  path: rootEnvPath,
});

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not defined. Make sure .env.local is loaded before Prisma client initialization."
  );
}

const pool = new pg.Pool({
  connectionString,
  // Per-instance pool. Keep (instances x max) below the database's max_connections.
  max: Number(process.env.DATABASE_POOL_MAX ?? 10),
  idleTimeoutMillis: 30_000,
  // Serverless Postgres (e.g. Neon) suspends idle compute; waking it can take several seconds,
  // so a short connect timeout turns the first request after a pause into a 500.
  connectionTimeoutMillis: Number(process.env.DATABASE_CONNECT_TIMEOUT_MS ?? 20_000),
  keepAlive: true,
});

// An idle client that the server drops (network blip, compute suspend) emits 'error' on the pool;
// without a listener that would crash the process.
pool.on("error", (err) => {
  console.error(JSON.stringify({ level: "error", message: "db_pool_client_error", error: String(err?.message ?? err) }));
});

const adapter = new PrismaPg(pool);

const globalForPrisma = globalThis as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    // Never log every query in production (noise + potential personal data in parameters).
    log: process.env.PRISMA_LOG_QUERIES === "true" ? ["query", "error", "warn"] : ["error", "warn"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}