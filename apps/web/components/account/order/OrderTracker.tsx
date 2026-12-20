"use client";

import { Check, Truck, X } from "lucide-react";

// Customer-facing order tracking: progress steps + the status history recorded by the shop,
// the admin and the delivery partner.

const STEPS = [
  { key: "PENDING", label: "Order placed" },
  { key: "CONFIRMED", label: "Confirmed" },
  { key: "PACKED", label: "Being prepared" },
  { key: "READY_FOR_DISPATCH", label: "Ready for dispatch" },
  { key: "SHIPPED", label: "Picked up" },
  { key: "OUT_FOR_DELIVERY", label: "Out for delivery" },
  { key: "ARRIVED", label: "Partner arrived" },
  { key: "DELIVERED", label: "Delivered" },
];

export const CUSTOMER_STATUS_LABEL: Record<string, string> = {
  PENDING: "Order placed",
  CONFIRMED: "Confirmed",
  PACKED: "Being prepared",
  READY_FOR_DISPATCH: "Ready for dispatch",
  SHIPPED: "Picked up by delivery partner",
  OUT_FOR_DELIVERY: "Out for delivery",
  ARRIVED: "Delivery partner arrived",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

export default function OrderTracker({ order }: { order: any }) {
  const cancelled = order.status === "CANCELLED";
  const current = STEPS.findIndex((s) => s.key === order.status);
  // Collapse repeated entries for the same stage (e.g. a partner assignment note at the same stage).
  const history: any[] = (order.statusHistory ?? []).filter((h: any, i: number, all: any[]) => i === 0 || all[i - 1].status !== h.status);
  const partner = order.delivery?.deliveryBoy;

  return (
    <section aria-label="Order tracking" className="space-y-5 rounded-xl border border-[#EAE3D2] bg-white p-6">
      <h3 className="font-serif text-lg font-medium text-[#1B3B2B]">Track your order</h3>

      {cancelled ? (
        <p className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
          <X className="h-4 w-4" /> This order was cancelled.
          {order.payment?.provider === "RAZORPAY" && order.payment?.status === "REFUNDED" && " Your payment has been refunded."}
        </p>
      ) : (
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-7 sm:gap-1">
          {STEPS.map((s, i) => {
            const done = i < current || order.status === "DELIVERED";
            const active = i === current && order.status !== "DELIVERED";
            return (
              <li key={s.key} className="flex items-center gap-2 sm:flex-col sm:text-center">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${
                    done ? "border-[#1F5E3B] bg-[#1F5E3B] text-white" : active ? "border-[#C89B3C] bg-[#C89B3C]/15 text-[#1B3B2B]" : "border-[#EAE3D2] text-[#7C7467]"
                  }`}
                  aria-current={active ? "step" : undefined}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                <span className={`text-[11px] ${done || active ? "font-semibold text-[#1B3B2B]" : "text-[#7C7467]"}`}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      {partner && !cancelled && order.status !== "DELIVERED" && (
        <p className="flex items-center gap-2 rounded-lg bg-[#FCFAF7] px-3 py-2 text-xs text-[#1B3B2B]">
          <Truck className="h-4 w-4 text-[#C89B3C]" /> Delivery partner: <b>{partner.name}</b>
          {partner.phone && (
            <a href={`tel:${partner.phone}`} className="ml-1 text-[#1F5E3B] underline">
              {partner.phone}
            </a>
          )}
        </p>
      )}

      {history.length > 0 && (
        <ol className="space-y-2 border-l border-[#EAE3D2] pl-4">
          {[...history].reverse().map((h) => (
            <li key={h.id} className="text-xs">
              <span className="font-semibold text-[#1B3B2B]">{CUSTOMER_STATUS_LABEL[h.status] ?? h.status}</span>
              <span className="text-[#7C7467]"> · {new Date(h.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
