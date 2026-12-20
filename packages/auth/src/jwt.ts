import { JWTPayload } from "../../../apps/api/src/modules/auth/auth.types";
import { env } from "../../config/src";
import { jwtTokenValidator } from "../../validators/src/auth";
import jwt from 'jsonwebtoken';
import { randomUUID } from 'crypto';

export const generateAccessToken = (payload: JWTPayload): string => {
  try {
    const jwtP = jwtTokenValidator(payload);
    return jwt.sign(payload, env.JWT_SECRET, {
      expiresIn: `${Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 3600)}s`,
      issuer: 'shri_ayu',
      // Unique id per token: rotated refresh tokens always differ (enables reuse detection).
      jwtid: randomUUID(),
    });
  } catch (error) {
    throw new Error("Token error generation");
  }
};

export const generateRefreshToken = (payload: JWTPayload): string => {
  try {
    const jwtP = jwtTokenValidator(payload);
    return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
      expiresIn: `${Number(process.env.REFRESH_TOKEN_TTL_SECONDS ?? 60 * 60 * 24 * 30)}s`,
      issuer: 'shri_ayu',
      // Unique id per token: rotated refresh tokens always differ (enables reuse detection).
      jwtid: randomUUID(),
    });
  } catch (error) {
    throw new Error("Token error generation");
  }
};

export const verifyAccessToken = (token: string) => {
  try {
    return jwt.verify(token, env.JWT_SECRET, {
      issuer: 'shri_ayu',
      algorithms: ['HS256'],
    }) as any;
  } catch (error) {
    throw new Error("Token verification");
  }
};

export const verifyRefreshToken = (token: string) => {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET, {
      issuer: 'shri_ayu',
      algorithms: ['HS256'],
    }) as any;
  } catch (error) {
    throw new Error("Token verification Failed");
  }
};

