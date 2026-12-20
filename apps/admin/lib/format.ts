// Shared formatting + status vocabulary for the admin dashboard.

export const inr = (v: unknown, digits = 2) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: digits, minimumFractionDigits: digits }).format(Number(v ?? 0));

export const inrShort = (v: unknown) => {
  const n = Number(v ?? 0);
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(2)} L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(1)}k`;
  return inr(n, 0);
};

export const dateTime = (v?: string | Date | null) =>
  v ? new Date(v).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export const dateOnly = (v?: string | Date | null) =>
  v ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const shortId = (id?: string) => (id ? `#${id.slice(-8).toUpperCase()}` : "—");

export const ORDER_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "PACKED",
  "READY_FOR_DISPATCH",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatusKey = (typeof ORDER_STATUSES)[number];

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PACKED: "Processing",
  READY_FOR_DISPATCH: "Ready for dispatch",
  SHIPPED: "Picked up",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export const ORDER_STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  CONFIRMED: "bg-sky-50 text-sky-800 border-sky-200",
  PACKED: "bg-indigo-50 text-indigo-800 border-indigo-200",
  READY_FOR_DISPATCH: "bg-violet-50 text-violet-800 border-violet-200",
  SHIPPED: "bg-teal-50 text-teal-800 border-teal-200",
  OUT_FOR_DELIVERY: "bg-cyan-50 text-cyan-800 border-cyan-200",
  DELIVERED: "bg-emerald-50 text-emerald-800 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

// Same rules as the API (apps/api/src/modules/orders/order-lifecycle.ts); the API re-validates.
export const ORDER_NEXT: Record<string, OrderStatusKey[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PACKED", "READY_FOR_DISPATCH", "CANCELLED"],
  PACKED: ["READY_FOR_DISPATCH", "CANCELLED"],
  READY_FOR_DISPATCH: ["SHIPPED", "PACKED", "CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED", "SHIPPED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const PAYMENT_TONE: Record<string, string> = {
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  SUCCESS: "bg-emerald-50 text-emerald-800 border-emerald-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-gray-100 text-gray-700 border-gray-200",
};

export const COUPON_TONE: Record<string, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  SCHEDULED: "bg-sky-50 text-sky-800 border-sky-200",
  EXPIRED: "bg-gray-100 text-gray-600 border-gray-200",
  DISABLED: "bg-rose-50 text-rose-700 border-rose-200",
  EXHAUSTED: "bg-amber-50 text-amber-800 border-amber-200",
};

export function apiError(e: any, fallback = "Something went wrong.") {
  return e?.response?.data?.message ?? e?.message ?? fallback;
}

export const APP_URLS = {
  web: process.env.NEXT_PUBLIC_WEB_URL ?? "http://localhost:3000",
  admin: process.env.NEXT_PUBLIC_ADMIN_URL ?? "http://localhost:3001",
  delivery: process.env.NEXT_PUBLIC_DELIVERY_URL ?? "http://localhost:3002",
};
