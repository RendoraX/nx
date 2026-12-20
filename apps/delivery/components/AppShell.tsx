"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, ApiError, type PartnerProfile } from "@/lib/api";

// ─── Icons (inline SVG to avoid icon lib dependency) ─────────────────────────

function HomeIcon({ active }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill={active ? "#802641" : "none"} stroke={active ? "#802641" : "#6b7280"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9.5L12 3l9 6.5V20a1 1 0 01-1 1H4a1 1 0 01-1-1V9.5z"/>
      <path d="M9 21V12h6v9"/>
    </svg>
  );
}
function OrderIcon({ active }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={active ? "#802641" : "#6b7280"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2"/>
      <path d="M7 8h10M7 12h6M7 16h4"/>
    </svg>
  );
}
function EarningIcon({ active }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={active ? "#802641" : "#6b7280"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6"/>
    </svg>
  );
}
function ProfileIcon({ active }: { active?: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={active ? "#802641" : "#6b7280"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="4"/>
      <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
    </svg>
  );
}
function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 01-3.46 0"/>
    </svg>
  );
}

// ─── Shared profile hook ───────────────────────────────────────────────────────

export function useProfile() {
  const router = useRouter();
  const [profile, setProfile] = useState<PartnerProfile | null>(null);
  const [error, setError] = useState("");
  const load = async () => {
    try {
      const r = await api<{ profile: PartnerProfile }>("/api/delivery/me");
      setProfile(r.profile);
      setError("");
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return router.replace("/login");
      setError("Could not load your profile.");
    }
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 20_000);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { profile, setProfile, error, reload: load };
}

// ─── Top header ───────────────────────────────────────────────────────────────

export function AppHeader({ profile, title }: { profile: PartnerProfile | null; title?: string }) {
  return (
    <header className="sticky top-0 z-30 w-full" style={{ background: "#2a3b56" }}>
      <div className="mx-auto flex w-full max-w-lg items-center justify-between px-4 py-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-white/60">Shri Vishwanath</p>
          <p className="truncate text-base font-bold text-white leading-tight">{title ?? "Deliveries"}</p>
        </div>
        <div className="flex items-center gap-3">
          {profile && (
            <div className="text-right">
              <p className="text-xs text-white/70 leading-tight">Partner</p>
              <p className="text-xs font-semibold text-white leading-tight">{profile.name.split(" ")[0]}</p>
            </div>
          )}
          <button className="relative rounded-full p-1.5" style={{ background: "rgba(255,255,255,0.12)" }}>
            <BellIcon />
          </button>
        </div>
      </div>
    </header>
  );
}

// ─── Bottom nav bar ───────────────────────────────────────────────────────────

export function BottomNav() {
  const path = usePathname();
  const tabs = [
    { href: "/dashboard", label: "Home",    Icon: HomeIcon },
    { href: "/orders",    label: "Orders",  Icon: OrderIcon },
    { href: "/earnings",  label: "Earnings",Icon: EarningIcon },
    { href: "/profile",   label: "Profile", Icon: ProfileIcon },
  ];
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 border-t bg-white" style={{ borderColor: "#e5e7eb", paddingBottom: "env(safe-area-inset-bottom, 0px)" }}>
      <div className="mx-auto flex max-w-lg items-center justify-around py-2">
        {tabs.map(({ href, label, Icon }) => {
          const active = path.startsWith(href);
          return (
            <Link key={href} href={href} className="flex flex-col items-center gap-0.5 px-4 py-1">
              <Icon active={active} />
              <span className="text-[10px] font-medium" style={{ color: active ? "#802641" : "#6b7280" }}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

// ─── Availability toggle ──────────────────────────────────────────────────────

export function AvailabilityToggle({ profile, onChange }: { profile: PartnerProfile; onChange: (p: PartnerProfile, newly: number) => void }) {
  const [busy, setBusy] = useState(false);
  async function toggle() {
    setBusy(true);
    try {
      const r = await api<{ isAvailable: boolean; newlyAssigned: number }>("/api/delivery/me/availability", {
        method: "PATCH",
        body: JSON.stringify({ isAvailable: !profile.isAvailable }),
      });
      onChange({ ...profile, isAvailable: r.isAvailable }, r.newlyAssigned);
    } finally {
      setBusy(false);
    }
  }
  const on = profile.isAvailable;
  return (
    <button
      onClick={toggle}
      disabled={busy}
      role="switch"
      aria-checked={on}
      className="flex w-full items-center justify-between rounded-2xl p-4 transition disabled:opacity-60"
      style={{ background: on ? "#f0fdf4" : "#f9fafb", border: `2px solid ${on ? "#16a34a" : "#e5e7eb"}` }}
    >
      <span>
        <span className="block font-bold text-sm" style={{ color: on ? "#15803d" : "#374151" }}>
          {on ? "🟢  On Duty" : "⚫  Off Duty"}
        </span>
        <span className="block text-xs mt-0.5" style={{ color: "#6b7280" }}>
          {on ? "Accepting new deliveries" : "Toggle to start receiving orders"}
        </span>
      </span>
      <span className="relative h-7 w-12 rounded-full transition-colors" style={{ background: on ? "#16a34a" : "#d1d5db" }}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

// ─── Stat card ────────────────────────────────────────────────────────────────

export function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="rounded-2xl bg-white p-4 shadow-sm flex flex-col gap-1">
      <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "#8b95a2" }}>{label}</p>
      <p className="text-2xl font-bold leading-none" style={{ color: color ?? "#2a3b56" }}>{value}</p>
      {sub && <p className="text-xs" style={{ color: "#8b95a2" }}>{sub}</p>}
    </div>
  );
}
