/**
 * Delivery OTP utilities — uses raw SQL via pg pool.
 *
 * We bypass the Prisma generated client for DeliveryOtp because the table was
 * added after the last `prisma generate` run. Raw SQL works against the live DB
 * regardless of whether the generated client knows about the model.
 *
 * Security model:
 *  - Cryptographically secure 6-digit OTP.
 *  - Only bcrypt hash stored — plain-text never persisted.
 *  - Expires after OTP_TTL_MINUTES (default 10).
 *  - Max OTP_MAX_ATTEMPTS (default 5) wrong attempts → OTP locked.
 *  - Resend cooldown OTP_RESEND_COOLDOWN_SECONDS (default 60).
 *  - New OTP invalidates all prior ones for the same order.
 */

import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { HttpError } from "../middleware/error.middleware";
import pg from "pg";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env.local") });

const OTP_TTL_MINUTES           = Number(process.env.OTP_TTL_MINUTES           ?? 10);
const OTP_MAX_ATTEMPTS          = Number(process.env.OTP_MAX_ATTEMPTS           ?? 5);
const OTP_RESEND_COOLDOWN_SECS  = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS ?? 60);
const BCRYPT_ROUNDS             = 10;

// Lazy singleton pool for OTP queries (shares env vars with the main pool)
let _pool: pg.Pool | null = null;
function pool(): pg.Pool {
  if (!_pool) {
    _pool = new pg.Pool({
      connectionString: process.env.DATABASE_URL!,
      max: 3,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: Number(process.env.DATABASE_CONNECT_TIMEOUT_MS ?? 20_000),
    });
    _pool.on("error", () => undefined);
  }
  return _pool;
}

function cuid(): string {
  return "c" + crypto.randomBytes(16).toString("hex");
}

function generatePlain(): string {
  const n = crypto.randomBytes(4).readUInt32BE(0) % 1_000_000;
  return n.toString().padStart(6, "0");
}

// ─── Row type ────────────────────────────────────────────────────────────────

interface OtpRow {
  id: string;
  orderId: string;
  otpHash: string;
  expiresAt: Date;
  attempts: number;
  invalidatedAt: Date | null;
  createdAt: Date;
}

async function findOtp(orderId: string): Promise<OtpRow | null> {
  const { rows } = await pool().query<OtpRow>(
    `SELECT id, "orderId", "otpHash", "expiresAt", attempts, "invalidatedAt", "createdAt"
     FROM "DeliveryOtp" WHERE "orderId" = $1`,
    [orderId]
  );
  return rows[0] ?? null;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Generate (or regenerate) a delivery OTP.
 * Returns the PLAIN-TEXT OTP — send it to the customer only.
 */
export async function generateOtp(orderId: string): Promise<string> {
  const existing = await findOtp(orderId);

  if (existing && !existing.invalidatedAt) {
    const cooldownMs = OTP_RESEND_COOLDOWN_SECS * 1000;
    const elapsed = Date.now() - existing.createdAt.getTime();
    if (elapsed < cooldownMs) {
      const wait = Math.ceil((cooldownMs - elapsed) / 1000);
      throw new HttpError(429, `Please wait ${wait}s before requesting a new OTP.`, "OTP_COOLDOWN");
    }
    // Invalidate old one
    await pool().query(
      `UPDATE "DeliveryOtp" SET "invalidatedAt" = NOW() WHERE "orderId" = $1 AND "invalidatedAt" IS NULL`,
      [orderId]
    );
  }

  const plain   = generatePlain();
  const otpHash = await bcrypt.hash(plain, BCRYPT_ROUNDS);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  if (existing) {
    // Update existing row
    await pool().query(
      `UPDATE "DeliveryOtp"
       SET "otpHash"=$1, "expiresAt"=$2, attempts=0, "invalidatedAt"=NULL, "createdAt"=NOW()
       WHERE "orderId"=$3`,
      [otpHash, expiresAt, orderId]
    );
  } else {
    // Insert new row
    await pool().query(
      `INSERT INTO "DeliveryOtp" (id, "orderId", "otpHash", "expiresAt", attempts, "invalidatedAt", "createdAt")
       VALUES ($1, $2, $3, $4, 0, NULL, NOW())`,
      [cuid(), orderId, otpHash, expiresAt]
    );
  }

  return plain;
}

export type VerifyResult = "ok" | "wrong" | "expired" | "locked" | "not_found";

/**
 * Verify a delivery OTP. Increments attempt counter on failure.
 */
export async function verifyOtp(orderId: string, candidate: string): Promise<VerifyResult> {
  const record = await findOtp(orderId);
  if (!record || record.invalidatedAt) return "not_found";

  if (record.expiresAt < new Date()) {
    await pool().query(
      `UPDATE "DeliveryOtp" SET "invalidatedAt"=NOW() WHERE "orderId"=$1`,
      [orderId]
    );
    return "expired";
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) return "locked";

  const match = await bcrypt.compare(candidate, record.otpHash);

  if (!match) {
    const newAttempts = record.attempts + 1;
    await pool().query(
      `UPDATE "DeliveryOtp" SET attempts=$1, "invalidatedAt"=CASE WHEN $1 >= $2 THEN NOW() ELSE NULL END
       WHERE "orderId"=$3`,
      [newAttempts, OTP_MAX_ATTEMPTS, orderId]
    );
    return newAttempts >= OTP_MAX_ATTEMPTS ? "locked" : "wrong";
  }

  // Correct — invalidate immediately
  await pool().query(
    `UPDATE "DeliveryOtp" SET "invalidatedAt"=NOW() WHERE "orderId"=$1`,
    [orderId]
  );
  return "ok";
}

/**
 * Returns seconds until the customer can request a new OTP. 0 = can request now.
 */
export async function otpResendCooldown(orderId: string): Promise<number> {
  const record = await findOtp(orderId);
  if (!record || record.invalidatedAt) return 0;
  const elapsed = Date.now() - record.createdAt.getTime();
  const remaining = OTP_RESEND_COOLDOWN_SECS * 1000 - elapsed;
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
}
