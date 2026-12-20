/**
 * Firebase Cloud Messaging – server-side notification sender.
 *
 * Uses the Firebase Admin SDK (HTTP v1 API).
 * Service account credentials live ONLY here, server-side. Never exposed to clients.
 *
 * Required env vars:
 *   FIREBASE_PROJECT_ID
 *   FIREBASE_CLIENT_EMAIL
 *   FIREBASE_PRIVATE_KEY   (the PEM key – newlines may be escaped as \n)
 */

import { prisma } from "../../../../packages/database/src/client";

let _app: any = null;
let _messaging: any = null;

function getMessaging() {
  if (_messaging) return _messaging;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    return null; // FCM not configured – notifications silently skipped
  }

  try {
    // Dynamic import keeps firebase-admin out of the bundle when not configured.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const admin = require("firebase-admin");
    if (!_app) {
      _app = admin.initializeApp({
        credential: admin.credential.cert({ projectId, clientEmail, privateKey }),
      });
    }
    _messaging = admin.messaging(_app);
    return _messaging;
  } catch (err: any) {
    console.error(JSON.stringify({ level: "error", message: "fcm_init_failed", error: String(err?.message ?? err) }));
    return null;
  }
}

export interface FcmPayload {
  title: string;
  body: string;
  /** Deep-link data for navigation on notification tap. */
  data?: Record<string, string>;
}

/**
 * Send a notification to all registered devices of a user.
 * Invalid/stale tokens are cleaned up automatically.
 * Never throws – a notification failure must never break the order flow.
 */
export async function sendToUser(userId: string, payload: FcmPayload): Promise<void> {
  const messaging = getMessaging();
  if (!messaging) return; // FCM not configured

  const rows = await prisma.deviceToken.findMany({
    where: { userId },
    select: { id: true, token: true },
  });
  if (!rows.length) return;

  const staleIds: string[] = [];

  await Promise.allSettled(
    rows.map(async (row) => {
      try {
        await messaging.send({
          token: row.token,
          notification: { title: payload.title, body: payload.body },
          data: payload.data ?? {},
          android: {
            priority: "high",
            notification: {
              sound: "default",
              channelId: "default",
              clickAction: "FLUTTER_NOTIFICATION_CLICK",
            },
          },
          apns: {
            payload: { aps: { sound: "default", badge: 1 } },
          },
        });
      } catch (err: any) {
        const code: string = err?.errorInfo?.code ?? err?.code ?? "";
        // These codes mean the token is permanently invalid; remove it.
        if (
          code.includes("registration-token-not-registered") ||
          code.includes("invalid-registration-token") ||
          code.includes("mismatched-credential")
        ) {
          staleIds.push(row.id);
        } else {
          console.error(JSON.stringify({ level: "warn", message: "fcm_send_failed", token: row.token.slice(-8), error: code }));
        }
      }
    }),
  );

  if (staleIds.length) {
    await prisma.deviceToken.deleteMany({ where: { id: { in: staleIds } } }).catch(() => undefined);
  }
}

/**
 * Send to multiple users (e.g. all admins). Best-effort, errors logged.
 */
export async function sendToUsers(userIds: string[], payload: FcmPayload): Promise<void> {
  await Promise.allSettled(userIds.map((id) => sendToUser(id, payload)));
}
