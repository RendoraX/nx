// Central runtime configuration for the API.
// Everything security-relevant is read from the environment; nothing secret has a default.

const isProd = process.env.NODE_ENV === "production";

function list(value: string | undefined, fallback: string[]): string[] {
  if (!value) return fallback;
  return value
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const runtime = {
  isProd,
  port: Number(process.env.PORT ?? 4000),

  // Comma separated list of browser origins allowed to call the API with cookies.
  corsOrigins: list(
    process.env.CORS_ORIGINS,
    isProd ? [] : ["http://localhost:3000", "http://localhost:3001", "http://localhost:3002"],
  ),

  // Number of reverse-proxy hops in front of the API (nginx = 1). Used for req.ip.
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS ?? 1),

  // Public URL of the customer website (used in emails: reset links etc.)
  webAppUrl: process.env.WEB_APP_URL ?? "http://localhost:3000",

  // Cookie settings. SameSite=None is needed when web and API live on different sites
  // (e.g. vercel.app + onrender.com). CSRF is then enforced by the origin check middleware.
  cookieSameSite: (process.env.COOKIE_SAMESITE ?? (isProd ? "none" : "lax")) as "lax" | "strict" | "none",
  cookieDomain: process.env.COOKIE_DOMAIN || undefined,

  accessTokenTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 60 * 60), // 1h
  refreshTokenTtlSeconds: Number(process.env.REFRESH_TOKEN_TTL_SECONDS ?? 60 * 60 * 24 * 30), // 30d

  redisUrl: process.env.REDIS_URL,

  jsonBodyLimit: process.env.JSON_BODY_LIMIT ?? "100kb",

  // Pending (unpaid) online orders older than this release their stock reservation.
  reservationTtlMinutes: Number(process.env.RESERVATION_TTL_MINUTES ?? 30),
};

export class ConfigMissingError extends Error {
  constructor(public variables: string[]) {
    super(`Missing configuration: ${variables.join(", ")}`);
  }
}

/** Online payments need the key id + secret. The webhook secret is only needed by the webhook. */
export function onlinePaymentsConfigured() {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function razorpayConfig() {
  const missing = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"].filter((k) => !process.env[k]);
  if (missing.length) throw new ConfigMissingError(missing);
  return { keyId: process.env.RAZORPAY_KEY_ID!, keySecret: process.env.RAZORPAY_KEY_SECRET! };
}

export function razorpayWebhookSecret() {
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) throw new ConfigMissingError(["RAZORPAY_WEBHOOK_SECRET"]);
  return process.env.RAZORPAY_WEBHOOK_SECRET;
}

/** Non-fatal configuration problems, printed at startup so a half-configured server is obvious. */
export function configWarnings(): string[] {
  const w: string[] = [];
  if (!onlinePaymentsConfigured()) w.push("RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set: online payment is disabled (Cash on delivery still works).");
  if (!process.env.RAZORPAY_WEBHOOK_SECRET) w.push("RAZORPAY_WEBHOOK_SECRET not set: Razorpay webhooks will be rejected (payments still confirm via the checkout callback).");
  if (!process.env.REDIS_URL) w.push("REDIS_URL not set: rate limits are per-process, OTP attempt limits and idempotency keys are off.");
  if (!process.env.WEB_APP_URL) w.push("WEB_APP_URL not set: password-reset emails link to http://localhost:3000.");
  if (process.env.EMAIL_TRANSPORT !== "log" && (!process.env.NODEMAILER_USER || !process.env.NODEMAILER_PASS)) w.push("NODEMAILER_USER / NODEMAILER_PASS not set: emails (verification codes, password resets, order updates) cannot be sent.");
  return w;
}

export function assertProductionConfig() {
  if (!isProd) return;
  const problems: string[] = [];
  for (const name of [
    "DATABASE_URL",
    "JWT_SECRET",
    "JWT_REFRESH_SECRET",
    "REDIS_URL",
    "CORS_ORIGINS",
    "WEB_APP_URL",
  ]) {
    if (!process.env[name]) problems.push(`${name} is not set`);
  }
  for (const name of ["JWT_SECRET", "JWT_REFRESH_SECRET"]) {
    if ((process.env[name] ?? "").length < 32) problems.push(`${name} must be at least 32 characters`);
  }
  if (process.env.JWT_SECRET && process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
    problems.push("JWT_SECRET and JWT_REFRESH_SECRET must be different");
  }
  if (problems.length) {
    throw new Error(`Refusing to start in production:\n - ${problems.join("\n - ")}`);
  }
}
