"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, inr, STATUS_LABEL, type Delivery } from "@/lib/api";
import { AppHeader, BottomNav, useProfile } from "@/components/AppShell";

const TABS = [
  { key: "active",    label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "history",   label: "History" },
] as const;
type Scope = typeof TABS[number]["key"];

const STATUS_DOT: Record<string, string> = {
  OUT_FOR_DELIVERY: "#ef4444", ARRIVED: "#802641", DELIVERED: "#16a34a",
  SHIPPED: "#f59e0b", CONFIRMED: "#3b82f6", CANCELLED: "#9ca3af",
};

export default function OrdersPage() {
  const router = useRouter();
  const { profile } = useProfile();
  const [scope, setScope] = useState<Scope>("active");
  const [items, setItems] = useState<Delivery[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ deliveries: Delivery[] }>(`/api/delivery/orders?scope=${scope}`);
      setItems(r.deliveries);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return router.replace("/login");
      setError("Could not load orders.");
    }
  }, [scope, router]);

  useEffect(() => { setItems(null); load(); }, [load]);

  return (
    <div className="flex flex-col min-h-screen pb-20">
      <AppHeader profile={profile} title="My Orders" />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 space-y-3">

        {/* Tab bar */}
        <div className="flex gap-1 rounded-2xl p-1" style={{ background: "#e5e7eb" }}>
          {TABS.map(({ key, label }) => (
            <button key={key} onClick={() => setScope(key)}
              className="flex-1 rounded-xl py-1.5 text-xs font-semibold transition-all"
              style={{ background: scope === key ? "white" : "transparent", color: scope === key ? "#802641" : "#6b7280", boxShadow: scope === key ? "0 1px 4px rgba(0,0,0,0.1)" : "none" }}>
              {label}
            </button>
          ))}
        </div>

        {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {items === null ? (
          <div className="space-y-2">{[1,2,3,4].map((i) => <div key={i} className="h-20 animate-pulse rounded-2xl" style={{ background: "#e5e7eb" }} />)}</div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-center">
            <div className="text-5xl mb-3">📋</div>
            <p className="font-semibold" style={{ color: "#2a3b56" }}>No {scope} orders</p>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((d) => {
              const a = d.order.Address;
              return (
                <Link key={d.id} href={`/orders/${d.orderId}`}
                  className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm">
                  <div className="h-3 w-3 rounded-full flex-shrink-0"
                    style={{ background: STATUS_DOT[d.order.status] ?? "#9ca3af" }} />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-sm" style={{ color: "#1a1a2e" }}>#{d.orderId.slice(-8).toUpperCase()}</p>
                    <p className="text-xs truncate mt-0.5" style={{ color: "#6b7280" }}>{a.fullName} · {a.line1}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs font-semibold" style={{ color: "#2a3b56" }}>{STATUS_LABEL[d.order.status] ?? d.order.status}</p>
                    {Number(d.order.collectAmount) > 0 && (
                      <p className="text-xs" style={{ color: "#b45309" }}>{inr(d.order.collectAmount)}</p>
                    )}
                  </div>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8b95a2" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
                </Link>
              );
            })}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
