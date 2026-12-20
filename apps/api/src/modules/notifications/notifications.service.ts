/**
 * Push notification service – device token management + FCM dispatch.
 */

import { prisma } from "../../../../../packages/database/src/client";
import { sendToUser, sendToUsers, type FcmPayload } from "../../lib/fcm";
import { HttpError } from "../../middleware/error.middleware";

// ─── Device token management ──────────────────────────────────────────────────

export async function registerDeviceToken(userId: string, token: string, platform: string = "android") {
  if (!token || typeof token !== "string" || token.length < 10) {
    throw new HttpError(400, "Invalid FCM token.", "INVALID_TOKEN");
  }
  const allowed = ["android", "ios", "web"];
  const plat = allowed.includes(platform) ? platform : "android";

  // Upsert: same token cannot belong to two users (device switched accounts)
  await prisma.deviceToken.upsert({
    where: { token },
    update: { userId, platform: plat, updatedAt: new Date() },
    create: { userId, token, platform: plat },
  });
}

export async function unregisterDeviceToken(userId: string, token: string) {
  await prisma.deviceToken.deleteMany({ where: { userId, token } });
}

export async function unregisterAllUserTokens(userId: string) {
  await prisma.deviceToken.deleteMany({ where: { userId } });
}

// ─── Notification helpers ─────────────────────────────────────────────────────

function safe(fn: () => Promise<void>) {
  fn().catch((err) => {
    console.error(JSON.stringify({ level: "error", message: "notification_failed", error: String(err?.message ?? err) }));
  });
}

// Customer notifications
export function notifyOrderPlacedPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Order Placed! 🎉",
    body: "Your order has been placed successfully. We'll start preparing it right away.",
    data: { type: "ORDER_STATUS", orderId, status: "PENDING", screen: "order-detail" },
  }));
}

export function notifyOrderConfirmedPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Order Confirmed ✅",
    body: "Your order has been confirmed and is being prepared.",
    data: { type: "ORDER_STATUS", orderId, status: "CONFIRMED", screen: "order-detail" },
  }));
}

export function notifyOrderDispatchedPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Order Dispatched 📦",
    body: "Your order has been dispatched and is on its way to you.",
    data: { type: "ORDER_STATUS", orderId, status: "SHIPPED", screen: "order-detail" },
  }));
}

export function notifyOutForDeliveryPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Out for Delivery 🚚",
    body: "Your order is out for delivery. Please be available to receive it.",
    data: { type: "ORDER_STATUS", orderId, status: "OUT_FOR_DELIVERY", screen: "order-detail" },
  }));
}

export function notifyDeliveryPartnerArrivedPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Your Delivery Partner Has Arrived! 🏠",
    body: "Your delivery partner is at your location. Open the app to view your delivery OTP.",
    data: { type: "DELIVERY_ARRIVED", orderId, screen: "order-detail" },
  }));
}

export function notifyDeliveryCompletedPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Order Delivered! ✅",
    body: "Your order has been successfully delivered. Thank you for shopping with us!",
    data: { type: "ORDER_STATUS", orderId, status: "DELIVERED", screen: "order-detail" },
  }));
}

export function notifyOrderCancelledPush(userId: string, orderId: string) {
  safe(() => sendToUser(userId, {
    title: "Order Cancelled",
    body: "Your order has been cancelled. If you have any questions, please contact support.",
    data: { type: "ORDER_STATUS", orderId, status: "CANCELLED", screen: "order-detail" },
  }));
}

// Delivery partner notifications
export function notifyDeliveryAssignedPush(partnerId: string, orderId: string) {
  safe(() => sendToUser(partnerId, {
    title: "New Delivery Assigned! 📋",
    body: `Order #${orderId.slice(-8).toUpperCase()} has been assigned to you. Open the app to view delivery details.`,
    data: { type: "DELIVERY_ASSIGNED", orderId, screen: "delivery-detail" },
  }));
}

export function notifyDeliveryReassignedPush(partnerId: string, orderId: string) {
  safe(() => sendToUser(partnerId, {
    title: "Delivery Reassigned",
    body: `Order #${orderId.slice(-8).toUpperCase()} has been reassigned to you.`,
    data: { type: "DELIVERY_ASSIGNED", orderId, screen: "delivery-detail" },
  }));
}

export function notifyDeliveryCancelledPush(partnerId: string, orderId: string) {
  safe(() => sendToUser(partnerId, {
    title: "Delivery Cancelled",
    body: `Order #${orderId.slice(-8).toUpperCase()} has been cancelled.`,
    data: { type: "DELIVERY_CANCELLED", orderId, screen: "dashboard" },
  }));
}

// Admin notifications
export async function notifyAdminsPush(payload: FcmPayload) {
  const admins = await prisma.user.findMany({
    where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: true },
    select: { id: true },
  });
  safe(() => sendToUsers(admins.map((a) => a.id), payload));
}
