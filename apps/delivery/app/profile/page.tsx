"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { AppHeader, BottomNav, useProfile } from "@/components/AppShell";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white shadow-sm overflow-hidden">
      <div className="px-4 py-3" style={{ borderBottom: "1px solid #f3f4f6" }}>
        <p className="text-xs font-bold uppercase tracking-widest" style={{ color: "#8b95a2" }}>{title}</p>
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center py-2" style={{ borderBottom: "1px solid #f9fafb" }}>
      <span className="text-sm" style={{ color: "#8b95a2" }}>{label}</span>
      <span className="text-sm font-semibold" style={{ color: "#1a1a2e" }}>{value || "—"}</span>
    </div>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const { profile, error } = useProfile();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await api("/api/auth/account/cred/update", { method: "PUT", body: JSON.stringify({ currentPassword: current, password: next }) });
      setMsg("✅ Password changed. Other devices were signed out.");
      setCurrent(""); setNext("");
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "Could not change password.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/login");
  }

  return (
    <div className="flex flex-col min-h-screen pb-20">
      <AppHeader profile={profile} title="Profile" />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 space-y-3">

        {error && <p className="rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {!profile ? (
          <div className="space-y-3">{[1,2,3].map((i) => <div key={i} className="h-32 animate-pulse rounded-2xl" style={{ background: "#e5e7eb" }} />)}</div>
        ) : (
          <>
            {/* Avatar + name */}
            <div className="rounded-2xl bg-white shadow-sm p-5 flex items-center gap-4"
              style={{ background: "linear-gradient(135deg, #2a3b56 0%, #1a2740 100%)" }}>
              <div className="h-16 w-16 rounded-full flex items-center justify-center text-2xl font-bold text-white flex-shrink-0"
                style={{ background: "#802641" }}>
                {profile.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-xl font-bold text-white leading-tight">{profile.name}</p>
                <p className="text-xs text-white/70 mt-0.5">{profile.email}</p>
                <span className="mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-bold"
                  style={{ background: profile.isActive ? "#16a34a" : "#dc2626", color: "white" }}>
                  {profile.isActive ? "Active" : "Inactive"}
                </span>
              </div>
            </div>

            {/* Personal info */}
            <Section title="Personal Information">
              <InfoRow label="Full name" value={profile.name} />
              <InfoRow label="Email" value={profile.email} />
              <InfoRow label="Phone" value={profile.phone ?? "Not set"} />
              <InfoRow label="Status" value={profile.isAvailable ? "On Duty" : "Off Duty"} />
              <InfoRow label="Member since" value={new Date(profile.createdAt).toLocaleDateString("en-IN")} />
            </Section>

            {/* Change password */}
            <Section title="Change Password">
              <form onSubmit={changePassword} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "#2a3b56" }}>Current password</label>
                  <input type="password" required value={current} onChange={(e) => setCurrent(e.target.value)}
                    className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                    style={{ border: "1.5px solid #e5e7eb", background: "white" }} />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: "#2a3b56" }}>New password</label>
                  <input type="password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)}
                    className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                    style={{ border: "1.5px solid #e5e7eb", background: "white" }} />
                </div>
                {msg && (
                  <p className="rounded-xl px-3 py-2 text-sm" style={{ background: msg.startsWith("✅") ? "#f0fdf4" : "#fee2e2", color: msg.startsWith("✅") ? "#15803d" : "#b91c1c" }}>
                    {msg}
                  </p>
                )}
                <button disabled={busy} className="w-full rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
                  style={{ background: "#2a3b56" }}>
                  {busy ? "Saving…" : "Update Password"}
                </button>
              </form>
            </Section>

            {/* Settings */}
            <Section title="Settings">
              <div className="space-y-1">
                {[
                  { label: "🌐  Language", value: "English" },
                  { label: "🔔  Notifications", value: "Enabled" },
                  { label: "📱  App version", value: "1.0.0" },
                ].map(({ label, value }) => (
                  <div key={label} className="flex justify-between py-2" style={{ borderBottom: "1px solid #f9fafb" }}>
                    <span className="text-sm" style={{ color: "#1a1a2e" }}>{label}</span>
                    <span className="text-sm" style={{ color: "#8b95a2" }}>{value}</span>
                  </div>
                ))}
              </div>
            </Section>

            {/* Logout */}
            <button onClick={logout}
              className="w-full rounded-2xl py-3.5 text-sm font-bold"
              style={{ border: "2px solid #dc2626", color: "#dc2626", background: "transparent" }}>
              Sign Out
            </button>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
