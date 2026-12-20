import type { NextFunction, Request, Response } from "express";
import { registerDeviceToken, unregisterDeviceToken, unregisterAllUserTokens } from "./notifications.service";

interface AuthRequest extends Request { user?: { id: string } }
type Handler = (req: AuthRequest, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: AuthRequest, res: Response, next: NextFunction) => fn(req, res).catch(next);

export const registerTokenEndpoint = handle(async (req, res) => {
  const { token, platform } = req.body;
  await registerDeviceToken(req.user!.id, String(token ?? ""), String(platform ?? "android"));
  return res.status(200).json({ success: true, message: "Device registered for push notifications." });
});

export const unregisterTokenEndpoint = handle(async (req, res) => {
  const { token } = req.body;
  await unregisterDeviceToken(req.user!.id, String(token ?? ""));
  return res.status(200).json({ success: true });
});

export const unregisterAllEndpoint = handle(async (req, res) => {
  await unregisterAllUserTokens(req.user!.id);
  return res.status(200).json({ success: true });
});
