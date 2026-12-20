// Thin client for the shop API. Auth is cookie based (httpOnly), so every call sends credentials.
const BASE = (process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;
async function refresh() {
  refreshing ??= fetch(`${BASE}/api/auth/rt-token`, { method: "POST", credentials: "include" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0));
  return refreshing;
}

export async function api<T = any>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
  if (res.status === 401 && retry && !path.startsWith("/api/auth/")) {
    if (await refresh()) return api<T>(path, init, false);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body?.message ?? "Request failed", body?.code);
  return body as T;
}

export type DeliveryStatus = "CONFIRMED" | "PACKED" | "READY_FOR_DISPATCH" | "SHIPPED" | "OUT_FOR_DELIVERY" | "ARRIVED" | "DELIVERED" | "CANCELLED" | "PENDING";

export interface Delivery {
  id: string;
  orderId: string;
  assignedAt: string;
  acceptedAt: string | null;
  pickedAt: string | null;
  deliveredAt: string | null;
  order: {
    id: string;
    status: DeliveryStatus;
    type: "PRODUCT" | "KIT";
    kitName: string | null;
    createdAt: string;
    paymentMode: "COD" | "RAZORPAY" | null;
    collectAmount: string;
    Address: { fullName: string; phone: string; line1: string; line2: string | null; postalCode: string };
    items: Array<{ quantity: number; variant: { size: string; product: { name: string } } }>;
    statusHistory?: Array<{ status: string; note: string | null; createdAt: string }>;
  };
}

export const STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Being prepared",
  PACKED: "Being packed",
  READY_FOR_DISPATCH: "Ready for pickup",
  SHIPPED: "Picked up",
  OUT_FOR_DELIVERY: "Out for delivery",
  ARRIVED: "Arrived at location",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const FAILED_REASONS: Array<{ value: string; label: string }> = [
  { value: "CUSTOMER_UNAVAILABLE", label: "Customer not available" },
  { value: "WRONG_ADDRESS", label: "Wrong / incomplete address" },
  { value: "CUSTOMER_REFUSED", label: "Customer refused" },
  { value: "PAYMENT_NOT_READY", label: "Cash not ready (COD)" },
  { value: "OTHER", label: "Other" },
];

export function mapsLink(a: Delivery["order"]["Address"]) {
  const q = encodeURIComponent([a.line1, a.line2, a.postalCode].filter(Boolean).join(", "));
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function inr(value: string | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(Number(value));
}

export interface PartnerProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  isAvailable: boolean;
  isActive: boolean;
  createdAt: string;
  maxActiveDeliveries: number;
  counts: { requests: number; active: number; completed: number; cancelled: number; total: number; deliveredToday: number };
}

export const APP_URLS = {
  web: process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000",
  admin: process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001",
};
