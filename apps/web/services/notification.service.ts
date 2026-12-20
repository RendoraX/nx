/**
 * Push Notification Service for Capacitor + Firebase Cloud Messaging (FCM).
 *
 * Usage:
 *   import { notificationService } from '@/services/notification.service';
 *   // In your app root / layout (once, after login):
 *   await notificationService.init(router);
 *
 * Features:
 *   - Requests notification permissions from the OS.
 *   - Obtains the FCM registration token and registers it with our backend.
 *   - Handles token refresh automatically.
 *   - Foreground notifications: shown as an in-app banner.
 *   - Background / closed: handled natively by FCM; tap navigates to the right screen.
 *   - Works in Capacitor (Android / iOS) and degrades gracefully in a plain browser.
 *   - Call shutdown() on logout to unregister the device.
 *
 * Required Capacitor plugin:
 *   npm install @capacitor/push-notifications
 *   npx cap sync android
 *
 * Required env variable (web app):
 *   NEXT_PUBLIC_FIREBASE_VAPID_KEY  (for web push; optional – Capacitor does not use it)
 */

import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

const API_BASE = (process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:4000').replace(/\/$/, '');

// ─── Types ───────────────────────────────────────────────────────────────────

interface NotifData {
  type?: string;
  orderId?: string;
  screen?: string;
  status?: string;
}

// ─── Platform detection ───────────────────────────────────────────────────────

function isCapacitor(): boolean {
  return typeof window !== 'undefined' && !!(window as any).Capacitor?.isNativePlatform?.();
}

// ─── Backend API ──────────────────────────────────────────────────────────────

async function registerToken(token: string, platform: string): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/notifications/device-token`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, platform }),
    });
  } catch (err) {
    console.warn('[FCM] token registration failed', err);
  }
}

async function unregisterToken(token: string): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/notifications/device-token`, {
      method: 'DELETE',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });
  } catch { /* best effort */ }
}

async function unregisterAll(): Promise<void> {
  try {
    await fetch(`${API_BASE}/api/notifications/device-tokens`, {
      method: 'DELETE',
      credentials: 'include',
    });
  } catch { /* best effort */ }
}

// ─── Navigation helper ────────────────────────────────────────────────────────

function navigateFromData(data: NotifData, router: AppRouterInstance): void {
  if (!data?.type) return;
  switch (data.type) {
    case 'ORDER_STATUS':
    case 'DELIVERY_ARRIVED':
      if (data.orderId) router.push(`/account/order/${data.orderId}`);
      break;
    case 'DELIVERY_ASSIGNED':
    case 'DELIVERY_CANCELLED':
      if (data.orderId) router.push(`/orders/${data.orderId}`);
      else router.push('/dashboard');
      break;
    default:
      router.push('/');
  }
}

// ─── Main service ─────────────────────────────────────────────────────────────

class NotificationService {
  private currentToken: string | null = null;
  private router: AppRouterInstance | null = null;
  private initialized = false;

  /** Call once after the user logs in, from the top-level layout. */
  async init(router: AppRouterInstance): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;
    this.router = router;

    if (isCapacitor()) {
      await this.initCapacitor();
    } else {
      await this.initWeb();
    }
  }

  /** Call on logout. Removes device token from backend and cleans up listeners. */
  async shutdown(): Promise<void> {
    if (this.currentToken) {
      await unregisterToken(this.currentToken);
      this.currentToken = null;
    }
    this.initialized = false;
    this.router = null;
  }

  // ─── Capacitor (Android / iOS) ──────────────────────────────────────────

  private async initCapacitor(): Promise<void> {
    // Dynamic import keeps this out of the web bundle entirely.
    let PushNotifications: any;
    try {
      const mod = await import('@capacitor/push-notifications');
      PushNotifications = mod.PushNotifications;
    } catch {
      console.warn('[FCM] @capacitor/push-notifications not installed. Run: npm install @capacitor/push-notifications && npx cap sync android');
      return;
    }

    // 1. Check / request permission
    const permStatus = await PushNotifications.checkPermissions();
    if (permStatus.receive === 'prompt') {
      const result = await PushNotifications.requestPermissions();
      if (result.receive !== 'granted') {
        console.info('[FCM] Notification permission denied.');
        return;
      }
    }
    if (permStatus.receive === 'denied') {
      console.info('[FCM] Notification permission denied.');
      return;
    }

    // 2. Register with FCM
    await PushNotifications.register();

    // 3. Token obtained
    PushNotifications.addListener('registration', async (token: { value: string }) => {
      console.info('[FCM] token obtained');
      this.currentToken = token.value;
      await registerToken(token.value, 'android');
    });

    // 4. Registration error
    PushNotifications.addListener('registrationError', (err: any) => {
      console.error('[FCM] registration error', err);
    });

    // 5. Foreground notifications – show as an in-app banner
    PushNotifications.addListener('pushNotificationReceived', (notification: any) => {
      this.showInAppBanner(notification.title ?? '', notification.body ?? '');
    });

    // 6. Notification tap (app backgrounded / closed) – navigate
    PushNotifications.addListener('pushNotificationActionPerformed', (action: any) => {
      const data: NotifData = action?.notification?.data ?? {};
      if (this.router) navigateFromData(data, this.router);
    });
  }

  // ─── Web browser (optional; FCM web push) ──────────────────────────────

  private async initWeb(): Promise<void> {
    // Web push is optional. It requires a Service Worker and a VAPID key.
    if (!('serviceWorker' in navigator) || !('Notification' in window)) return;
    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
    if (!vapidKey) return; // Not configured – skip silently

    try {
      // Dynamic import of the Firebase JS SDK (web)
      const { initializeApp, getApps } = await import('firebase/app');
      const { getMessaging, getToken, onMessage } = await import('firebase/messaging');

      const firebaseConfig = {
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
        appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
      };

      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      const messaging = getMessaging(app);

      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return;

      const token = await getToken(messaging, { vapidKey });
      if (token) {
        this.currentToken = token;
        await registerToken(token, 'web');
      }

      // Foreground messages
      onMessage(messaging, (payload) => {
        this.showInAppBanner(payload.notification?.title ?? '', payload.notification?.body ?? '');
      });
    } catch (err) {
      console.warn('[FCM] Web push initialization failed', err);
    }
  }

  // ─── In-app banner ──────────────────────────────────────────────────────

  private showInAppBanner(title: string, body: string): void {
    if (typeof document === 'undefined') return;
    const el = document.createElement('div');
    el.setAttribute('role', 'alert');
    el.style.cssText = `
      position: fixed; top: 1rem; left: 50%; transform: translateX(-50%);
      max-width: 90vw; width: 360px;
      background: #1B3B2B; color: #EAE3D2;
      border-left: 4px solid #C89B3C;
      border-radius: 12px; padding: 1rem 1.25rem;
      box-shadow: 0 8px 32px rgba(0,0,0,0.3);
      z-index: 9999; display: flex; flex-direction: column; gap: 4px;
      font-family: system-ui, sans-serif;
      animation: slidein 0.3s ease;
    `;
    el.innerHTML = `
      <strong style="font-size:14px;line-height:1.3">${title}</strong>
      <span style="font-size:12px;opacity:0.85">${body}</span>
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }
}

export const notificationService = new NotificationService();
