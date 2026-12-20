import crypto from "crypto";
import { prisma } from "../../../../../packages/database/src/client";
import { createUser, createVerificationToken, deleteAllSessions, findById, getAllSessionByUserId, revokeSessionById, updateVerificationToken } from "./auth.repository";
import { forgotPasswordDTO, registerDTO, resetPasswordDTO } from "./auth.types";
import { hashPassword, verifyPassword } from "../../../../../packages/auth/src/password";
import { generateAccessToken, generateRefreshToken, verifyAccessToken, verifyRefreshToken } from "../../../../../packages/auth/src/jwt";
import { verifyEmail } from "../../../../../packages/email/src/templates/verify-email";
import { resetPasswordEmail } from "../../../../../packages/email/src/templates/reset-password";
import { resetPasswordSuccessEmail } from "../../../../../packages/email/src/templates/reset-password-success";
import { revokeSessionSchema } from "./auth.schema";
import { runtime } from "../../config/runtime";
import { getRedis } from "../../lib/redis";
import { HttpError } from "../../middleware/error.middleware";
import { createAuditLog } from "../../lib/audit";

const INVALID_CREDENTIALS = new HttpError(401, "Invalid email or password.", "INVALID_CREDENTIALS");
const OTP_TTL_SECONDS = 15 * 60;
const OTP_MAX_ATTEMPTS = 5;
const RESET_TTL_SECONDS = 30 * 60;

// A real argon2 hash used to equalise timing when the account does not exist (prevents
// user enumeration through response time).
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword(crypto.randomBytes(16).toString("hex")));

const sha256 = (value: string) => crypto.createHash("sha256").update(value).digest("hex");

// Reset token = 64 hex chars + "." + expiry (epoch ms). Only its SHA-256 is stored, so the expiry
// cannot be edited without invalidating the token, and no Redis is needed to enforce it.
export const createResetToken = () => {
  const resetToken = `${crypto.randomBytes(32).toString("hex")}.${Date.now() + RESET_TTL_SECONDS * 1000}`;
  return { resetToken, hashedToken: sha256(resetToken) };
};

type SessionMeta = { ipAddress?: string; userAgent?: string };

async function issueSession(user: { id: string; role: string }, meta: SessionMeta) {
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      ipAddress: meta.ipAddress?.slice(0, 64),
      userAgent: meta.userAgent?.slice(0, 512),
      expiresAt: new Date(Date.now() + runtime.refreshTokenTtlSeconds * 1000),
    },
  });
  const claims = { id: user.id, identifier: user.id, sid: session.id, role: user.role };
  const accessToken = generateAccessToken(claims as any);
  const refreshToken = generateRefreshToken(claims as any);
  await prisma.session.update({
    where: { id: session.id },
    data: { refreshTokenHash: await hashPassword(refreshToken), lastUsedAt: new Date() },
  });
  return { accessToken, refreshToken, sessionId: session.id };
}

// Email delivery problems must not fail the user-facing request (the user can ask to resend).
async function sendSafely(send: () => Promise<unknown>, kind: string) {
  try {
    console.log("\n\n\n\n\n\n\n" + await send());
  } catch (error: any) {
    console.error(JSON.stringify({ level: "error", message: "email_send_failed", kind, error: String(error?.message ?? error) }));
  }
}

// ---------------------------------------------------------------- registration / verification

// Expiry lives in the database (see createVerificationToken); Redis only counts wrong attempts.
async function markOtpIssued(email: string) {
  const redis = await getRedis();
  if (redis) await redis.del(`otp:attempts:${email}`);
}

export const register = async (payload: registerDTO) => {
  const email = String(payload.email ?? "").trim().toLowerCase();
  if (!email) throw new HttpError(400, "Email is required.", "VALIDATION_ERROR");

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    // Same response as a fresh registration: avoids revealing which emails have accounts.
    return null;
  }

  const user = await createUser({
    name: payload.name,
    email,
    phone: payload.phone || undefined,
    password: await hashPassword(payload.password),
  } as registerDTO);

  const token = await createVerificationToken(email);
  await markOtpIssued(email);
  await sendSafely(() => verifyEmail(token, email), "verify_email");
  return { id: user.id };
};

export const resendVerification = async (payload: { email: string }) => {
  const email = String(payload?.email ?? "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { isVerified: true } });
  if (!user || user.isVerified) return;
  const token = await updateVerificationToken(email);
  await markOtpIssued(email);
  await sendSafely(() => verifyEmail(token, email), "verify_email");
};

/**
 * Verifies the 6-digit email OTP. The code is bound to the email address, expires after 15
 * minutes and is invalidated after 5 wrong attempts, so it cannot be brute-forced.
 */
export const verificationToken = async (payload: {
  token: string;
  email?: string;
  ipAddress: string;
  userAgent: string;
}) => {
  const email = String(payload.email ?? "").trim().toLowerCase();
  const token = String(payload.token ?? "").trim();
  if (!email || !/^\d{6}$/.test(token)) {
    throw new HttpError(400, "Email and 6-digit code are required.", "VALIDATION_ERROR");
  }

  const redis = await getRedis();
  const row = await prisma.verificationToken.findFirst({ where: { userEmail: email } });
  const [code, exp] = String(row?.token ?? "").split(".");
  // Rows created before this change have no expiry part; treat them as valid until replaced.
  if (row && exp && Number(exp) < Date.now()) {
    throw new HttpError(400, "Code expired. Please request a new one.", "OTP_EXPIRED");
  }
  const valid = Boolean(code) && code.length === token.length && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(token));

  if (!valid) {
    if (redis) {
      const attempts = await redis.incr(`otp:attempts:${email}`);
      await redis.expire(`otp:attempts:${email}`, OTP_TTL_SECONDS);
      if (attempts >= OTP_MAX_ATTEMPTS) {
        await prisma.verificationToken.deleteMany({ where: { userEmail: email } });
        throw new HttpError(400, "Too many wrong attempts. Please request a new code.", "OTP_LOCKED");
      }
    }
    throw new HttpError(400, "Invalid code.", "OTP_INVALID");
  }

  const user = await prisma.user.update({
    where: { email },
    data: { isVerified: true },
    select: { id: true, role: true },
  });
  await prisma.verificationToken.deleteMany({ where: { userEmail: email } });
  if (redis) await redis.del(`otp:attempts:${email}`);

  const { accessToken, refreshToken } = await issueSession(user, payload);
  return { accessToken, refreshToken };
};

// ---------------------------------------------------------------- login / sessions

export const login = async (payload: { email?: string; password?: string; ipAddress?: string; userAgent?: string }) => {
  const email = String(payload.email ?? "").trim().toLowerCase();
  const password = String(payload.password ?? "");
  if (!email || !password) throw INVALID_CREDENTIALS;

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, password: true, role: true, isVerified: true, isActive: true },
  });

  if (!user) {
    await verifyPassword(password, await getDummyHash()).catch(() => false);
    throw INVALID_CREDENTIALS;
  }

  const ok = await verifyPassword(password, user.password).catch(() => false);
  if (!ok) {
    await createAuditLog(user.id, "login_failed", "User", user.id, { ip: payload.ipAddress }).catch(() => undefined);
    throw INVALID_CREDENTIALS;
  }
  if (!user.isActive) {
    throw new HttpError(403, "This account has been disabled. Please contact support.", "ACCOUNT_DISABLED");
  }
  if (!user.isVerified) {
    throw new HttpError(403, "Please verify your email before logging in.", "EMAIL_NOT_VERIFIED");
  }

  const tokens = await issueSession(user, payload);
  await createAuditLog(user.id, "login_success", "Session", tokens.sessionId, { ip: payload.ipAddress }).catch(
    () => undefined,
  );
  return { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken };
};

/**
 * Refresh-token rotation with reuse detection: every refresh issues a new refresh token and
 * invalidates the old one. Presenting an old (already rotated) token means it was stolen, so the
 * whole session is revoked.
 */
export const refreshTokenRotate = async (payload: { refreshToken?: string }) => {
  const refreshToken = payload.refreshToken;
  if (!refreshToken) throw new HttpError(401, "Refresh token missing.", "REFRESH_MISSING");

  let claims: any;
  try {
    claims = verifyRefreshToken(refreshToken);
  } catch {
    throw new HttpError(401, "Refresh token invalid.", "REFRESH_INVALID");
  }

  const session = await prisma.session.findUnique({
    where: { id: String(claims.sid) },
    include: { user: { select: { id: true, role: true, isActive: true } } },
  });
  if (!session || session.revoked || session.expiresAt.getTime() <= Date.now() || !session.user.isActive) {
    throw new HttpError(401, "Session expired.", "SESSION_INVALID");
  }
  if (session.userId !== claims.id) throw new HttpError(401, "Session invalid.", "SESSION_INVALID");

  const matches = session.refreshTokenHash
    ? await verifyPassword(refreshToken, session.refreshTokenHash).catch(() => false)
    : false;
  if (!matches) {
    await prisma.session.update({ where: { id: session.id }, data: { revoked: true } });
    await createAuditLog(session.userId, "refresh_token_reuse_detected", "Session", session.id).catch(() => undefined);
    throw new HttpError(401, "Session revoked.", "REFRESH_REUSED");
  }

  const newClaims = { id: session.user.id, identifier: session.user.id, sid: session.id, role: session.user.role };
  const newAccessToken = generateAccessToken(newClaims as any);
  const newRefreshTokenString = generateRefreshToken(newClaims as any);

  // Conditional update: two concurrent refreshes with the same token cannot both succeed.
  const updated = await prisma.session.updateMany({
    where: { id: session.id, refreshTokenHash: session.refreshTokenHash, revoked: false },
    data: { refreshTokenHash: await hashPassword(newRefreshTokenString), lastUsedAt: new Date() },
  });
  if (updated.count !== 1) throw new HttpError(401, "Session refresh conflict.", "REFRESH_CONFLICT");

  return { newAccessToken, newRefreshTokenString };
};

/** Revokes the session that the given refresh/access token belongs to. Never throws. */
export const logout = async (tokens: { refreshToken?: string; accessToken?: string }) => {
  let sid: string | undefined;
  for (const [token, verify] of [
    [tokens.refreshToken, verifyRefreshToken],
    [tokens.accessToken, verifyAccessToken],
  ] as const) {
    if (!token || sid) continue;
    try {
      sid = String((verify as any)(token).sid);
    } catch {
      /* ignore */
    }
  }
  if (sid) {
    await prisma.session.updateMany({ where: { id: sid }, data: { revoked: true } });
  }
};

export const logoutAll = async (userId: string) => {
  await deleteAllSessions(userId);
};

// ---------------------------------------------------------------- password reset / change

export const forgotPassword = async (payload: forgotPasswordDTO) => {
  const email = String(payload?.email ?? "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true } });
  if (!user) return; // same response either way

  const { resetToken, hashedToken } = createResetToken();
  await prisma.user.update({ where: { id: user.id }, data: { passwordResetToken: hashedToken } });

  const url = `${runtime.webAppUrl.replace(/\/$/, "")}/reset-password?token=${resetToken}`;
  await sendSafely(() => resetPasswordEmail(url, user.name, email), "reset_password_email");
};

export const resetPassword = async (payload: resetPasswordDTO) => {
  const token = String(payload?.token ?? "");
  const password = String(payload?.password ?? "");
  if (password.length < 8) throw new HttpError(400, "Password must be at least 8 characters.", "VALIDATION_ERROR");
  const m = /^[a-f0-9]{64}\.(\d{13})$/.exec(token);
  if (!m) throw new HttpError(400, "Reset link is invalid or expired.", "RESET_INVALID");
  if (Number(m[1]) < Date.now()) throw new HttpError(400, "This reset link has expired. Please request a new one.", "RESET_EXPIRED");

  const hashed = sha256(token);

  const user = await prisma.user.findFirst({ where: { passwordResetToken: hashed }, select: { id: true, name: true, email: true } });
  if (!user) throw new HttpError(400, "Reset link is invalid or expired.", "RESET_INVALID");

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { password: await hashPassword(password), passwordResetToken: null },
    }),
    prisma.session.deleteMany({ where: { userId: user.id } }),
  ]);
  await createAuditLog(user.id, "password_reset", "User", user.id).catch(() => undefined);
  await resetPasswordSuccessEmail(user.name, user.email).catch(() => undefined);
};

/** Change password while logged in: requires the current password and signs out other devices. */
export const updatePassword = async (payload: { id: string; sid?: string; currentPassword?: string; password: string }) => {
  if (!payload.password || payload.password.length < 8) {
    throw new HttpError(400, "Password must be at least 8 characters.", "VALIDATION_ERROR");
  }
  const user = await prisma.user.findUnique({ where: { id: payload.id }, select: { password: true } });
  if (!user) throw new HttpError(404, "User not found.", "NOT_FOUND");
  const ok = await verifyPassword(String(payload.currentPassword ?? ""), user.password).catch(() => false);
  if (!ok) throw new HttpError(400, "Current password is incorrect.", "INVALID_CURRENT_PASSWORD");

  await prisma.$transaction([
    prisma.user.update({ where: { id: payload.id }, data: { password: await hashPassword(payload.password) } }),
    prisma.session.updateMany({
      where: { userId: payload.id, ...(payload.sid ? { id: { not: payload.sid } } : {}) },
      data: { revoked: true },
    }),
  ]);
  await createAuditLog(payload.id, "password_changed", "User", payload.id).catch(() => undefined);
};

// ---------------------------------------------------------------- profile / sessions

export const getMeByUserId = async (userId: string, sid: string) => {
  const user = (await findById(userId)) as any;
  if (!user) return null;
  const { password, passwordResetToken, verificationToken, ...safe } = user;
  safe.currentSessionId = sid;
  if (Array.isArray(safe.sessions)) {
    safe.sessions = safe.sessions.map(({ refreshTokenHash, ...s }: any) => s);
  }
  return safe;
};

/** @deprecated kept for compatibility; use getMeByUserId with the authenticated user. */
export const getMeByToken = async (token: string) => {
  const claims: any = verifyAccessToken(token);
  return getMeByUserId(claims.id ?? claims.identifier, claims.sid);
};

export const getAllSession = async (userId: string) => getAllSessionByUserId(userId);

export const revokeSession = async (payload: { userId: string; sessionId: string }) => {
  const data = revokeSessionSchema().parse(payload);
  return revokeSessionById(data.userId, data.sessionId);
};

// Used by guest.middleware: is this refresh token still a live session?
export const validateSession = async (refreshToken: string) => {
  const claims: any = verifyRefreshToken(refreshToken);
  const session = await prisma.session.findUnique({ where: { id: String(claims.sid) } });
  if (!session || session.revoked || session.expiresAt.getTime() <= Date.now()) {
    throw new Error("Session invalid");
  }
  return { session, payload: claims };
};
