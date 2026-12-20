"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, inr, STATUS_LABEL, type Delivery } from "@/lib/api";
import { AppHeader, AvailabilityToggle, BottomNav, StatCard, useProfile } from "@/components/AppShell";

type Scope = "requests" | "active" | "completed" | "cancelled" | "history";

const TABS: Array<{ key: Scope; label: string }> = [
  { key: "requests",  label: "New" },
  { key: "active",    label: "Active" },
  { key: "completed", label: "Done" },
  { key: "cancelled", label: "Cancelled" },
];

const STATUS_COLOR: Record<string, { bg: string; text: string }> = {
  CONFIRMED:          { bg: "#dbeafe", text: "#1d4ed8" },
  PACKED:             { bg: "#e0e7ff", text: "#4338ca" },
  READY_FOR_DISPATCH: { bg: "#fef3c7", text: "#b45309" },
  SHIPPED:            { bg: "#fef3c7", text: "#b45309" },
  OUT_FOR_DELIVERY:   { bg: "#fee2e2", text: "#b91c1c" },
  ARRIVED:            { bg: "#fce7f3", text: "#9d174d" },
  DELIVERED:          { bg: "#dcfce7", text: "#15803d" },
  CANCELLED:          { bg: "#f3f4f6", text: "#6b7280" },
};

function StatusBadge({ status }: { status: string }) {
  const c = STATUS_COLOR[status] ?? { bg: "#f3f4f6", text: "#6b7280" };
  return (
    <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: c.bg, color: c.text }}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function DeliveryCard({ d, onAccept, onDecline, busy }: { d: Delivery; onAccept?: () => void; onDecline?: () => void; busy: boolean }) {
  const a = d.order.Address;
  const cod = Number(d.order.collectAmount) > 0;
  return (
    <div className="rounded-2xl bg-white shadow-sm overflow-hidden">
      {/* Card header */}
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: "1px solid #f3f4f6" }}>
        <div>
          <p className="text-xs font-medium" style={{ color: "#8b95a2" }}>Order</p>
          <p className="font-bold text-sm" style={{ color: "#2a3b56" }}>#{d.orderId.slice(-8).toUpperCase()}</p>
        </div>
        <StatusBadge status={d.order.status} />
      </div>
      {/* Customer info */}
      <div className="px-4 py-3">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 h-9 w-9 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
            style={{ background: "#802641" }}>
            {a.fullName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-sm truncate" style={{ color: "#1a1a2e" }}>{a.fullName}</p>
            <p className="text-xs truncate mt-0.5" style={{ color: "#6b7280" }}>{a.line1}{a.line2 ? `, ${a.line2}` : ""}</p>
            <p className="text-xs" style={{ color: "#6b7280" }}>PIN {a.postalCode}</p>
          </div>
          {cod && (
            <div className="text-right flex-shrink-0">
              <p className="text-xs" style={{ color: "#8b95a2" }}>Collect</p>
              <p className="font-bold text-sm" style={{ color: "#802641" }}>{inr(d.order.collectAmount)}</p>
            </div>
          )}
        </div>
        {/* Items summary */}
        <div className="mt-2 flex flex-wrap gap-1">
          {d.order.items.slice(0, 3).map((it, i) => (
            <span key={i} className="rounded-lg px-2 py-0.5 text-xs" style={{ background: "#f4f4f4", color: "#6b7280" }}>
              {it.variant.product.name} ×{it.quantity}
            </span>
          ))}
          {d.order.items.length > 3 && (
            <span className="rounded-lg px-2 py-0.5 text-xs" style={{ background: "#f4f4f4", color: "#6b7280" }}>
              +{d.order.items.length - 3} more
            </span>
          )}
        </div>
      </div>
      {/* Actions */}
      <div className="px-4 pb-3 flex gap-2">
        {onAccept && onDecline ? (
          <>
            <button disabled={busy} onClick={onDecline}
              className="flex-1 rounded-xl py-2.5 text-sm font-semibold transition disabled:opacity-50"
              style={{ border: "2px solid #802641", color: "#802641", background: "transparent" }}>
              Decline
            </button>
            <button disabled={busy} onClick={onAccept}
              className="flex-1 rounded-xl py-2.5 text-sm font-semibold text-white transition disabled:opacity-50"
              style={{ background: "#802641" }}>
              Accept
            </button>
          </>
        ) : (
          <Link href={`/orders/${d.orderId}`}
            className="flex w-full items-center justify-center rounded-xl py-2.5 text-sm font-semibold text-white"
            style={{ background: d.order.status === "ARRIVED" ? "#802641" : "#2a3b56" }}>
            {d.order.status === "ARRIVED" ? "🔑  Enter OTP" : "View Details →"}
          </Link>
        )}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const { profile, setProfile, error: profileError, reload } = useProfile();
  const [scope, setScope] = useState<Scope>("active");
  const [items, setItems] = useState<Delivery[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const lastRequests = useRef<number | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await api<{ deliveries: Delivery[] }>(`/api/delivery/orders?scope=${scope}`);
      setItems(r.deliveries);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return router.replace("/login");
      setError("Could not load deliveries.");
    }
  }, [scope, router]);

  useEffect(() => {
    setItems(null);
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!profile) return;
    const n = profile.counts.requests;
    if (lastRequests.current !== null && n > lastRequests.current) {
      setNotice(`🔔 New delivery request${n - lastRequests.current > 1 ? "s" : ""} assigned!`);
      if (scope === "requests") load();
    }
    lastRequests.current = n;
  }, [profile, scope, load]);

  async function respond(orderId: string, action: "accept" | "decline") {
    setBusyId(orderId);
    try {
      await api(`/api/delivery/${orderId}/${action}`, { method: "PATCH", body: JSON.stringify({}) });
      setNotice(action === "accept" ? "✅ Delivery accepted!" : "Delivery declined.");
      await Promise.all([load(), reload()]);
    } catch (e) {
      setNotice(e instanceof ApiError ? e.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  const c = profile?.counts;

  return (
    <div className="flex flex-col min-h-screen pb-20">
      <AppHeader profile={profile} title="Dashboard" />

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 space-y-4">
        {/* Profile / availability */}
        {profile && (
          <AvailabilityToggle
            profile={profile}
            onChange={(p, n) => {
              setProfile(p);
              if (n) setNotice(`✅ ${n} order${n > 1 ? "s" : ""} newly assigned!`);
            }}
          />
        )}

        {/* Stats strip */}
        {c && (
          <div className="grid grid-cols-3 gap-3">
            <StatCard label="New" value={c.requests} color="#802641" />
            <StatCard label="Active" value={c.active} color="#2a3b56" />
            <StatCard label="Today" value={c.deliveredToday} color="#16a34a" sub="delivered" />
          </div>
        )}

        {/* Alerts */}
        {notice && (
          <div className="rounded-2xl px-4 py-3 text-sm font-medium" style={{ background: "#fef3c7", color: "#92400e" }}>
            {notice}
          </div>
        )}
        {profileError && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{profileError}</p>}
        {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {/* Tab bar */}
        <div className="flex gap-1 rounded-2xl p-1" style={{ background: "#e5e7eb" }}>
          {TABS.map(({ key, label }) => {
            const active = scope === key;
            const count = key === "requests" ? c?.requests : key === "active" ? c?.active : key === "completed" ? c?.completed : c?.cancelled;
            return (
              <button key={key} onClick={() => setScope(key)}
                className="flex-1 rounded-xl py-1.5 text-xs font-semibold transition-all"
                style={{ background: active ? "white" : "transparent", color: active ? "#802641" : "#6b7280", boxShadow: active ? "0 1px 4px rgba(0,0,0,0.1)" : "none" }}>
                {label}
                {count != null && count > 0 && (
                  <span className="ml-1 rounded-full px-1.5 text-[10px] font-bold" style={{ background: active ? "#802641" : "#6b7280", color: "white" }}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* List */}
        {items === null ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-2xl" style={{ background: "#e5e7eb" }} />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="text-5xl mb-3">📭</div>
            <p className="font-semibold" style={{ color: "#2a3b56" }}>No {scope} deliveries</p>
            <p className="text-sm mt-1" style={{ color: "#8b95a2" }}>
              {scope === "requests" ? "New assignments will appear here." : "Check other tabs."}
            </p>
          </div>
        ) : (
          <div className="space-y-3 pb-4">
            {items.map((d) => (
              <DeliveryCard
                key={d.id}
                d={d}
                busy={busyId === d.orderId}
                onAccept={scope === "requests" ? () => respond(d.orderId, "accept") : undefined}
                onDecline={scope === "requests" ? () => respond(d.orderId, "decline") : undefined}
              />
            ))}
          </div>
        )}
      </main>

      <BottomNav />
    </div>
  );
}
