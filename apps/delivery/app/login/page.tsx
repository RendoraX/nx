"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, APP_URLS } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("denied") ? "This app is only for delivery partners." : "");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      const me = await api<{ user: { role: string } }>("/api/auth/me");
      if (me.user.role === "ADMIN" || me.user.role === "SUPER_ADMIN") {
        window.location.href = APP_URLS.admin;
        return;
      }
      if (me.user.role !== "DELIVERY") {
        window.location.href = APP_URLS.web;
        return;
      }
      router.replace("/dashboard");
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 429
          ? "Too many attempts. Try again later."
          : err instanceof ApiError && err.code === "ACCOUNT_DISABLED"
          ? "Your account has been deactivated. Contact the store."
          : "Invalid email or password."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center min-h-screen p-6"
      style={{ background: "#2a3b56" }}>
      {/* Logo area */}
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 h-16 w-16 rounded-2xl flex items-center justify-center text-3xl"
          style={{ background: "#802641" }}>
          🚚
        </div>
        <p className="text-xs font-bold uppercase tracking-widest text-white/60">Delivery Partner</p>
        <h1 className="text-2xl font-bold text-white mt-1">Shri Vishwanath</h1>
        <p className="text-sm text-white/50 mt-1">Sign in to your delivery account</p>
      </div>

      {/* Form card */}
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold mb-1.5 uppercase tracking-wide" style={{ color: "#2a3b56" }}>
              Email address
            </label>
            <input id="email" type="email" autoComplete="username" required
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm outline-none transition-all"
              style={{ border: "1.5px solid #e5e7eb", background: "#f9fafb" }}
              onFocus={(e) => { e.target.style.borderColor = "#802641"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "#e5e7eb"; e.target.style.background = "#f9fafb"; }}
              placeholder="partner@example.com" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1.5 uppercase tracking-wide" style={{ color: "#2a3b56" }}>
              Password
            </label>
            <input id="password" type="password" autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm outline-none transition-all"
              style={{ border: "1.5px solid #e5e7eb", background: "#f9fafb" }}
              onFocus={(e) => { e.target.style.borderColor = "#802641"; e.target.style.background = "white"; }}
              onBlur={(e) => { e.target.style.borderColor = "#e5e7eb"; e.target.style.background = "#f9fafb"; }}
              placeholder="••••••••" />
          </div>

          {error && (
            <div className="rounded-xl px-4 py-3 text-sm" style={{ background: "#fee2e2", color: "#b91c1c" }}>
              {error}
            </div>
          )}

          <button disabled={busy}
            className="w-full rounded-xl py-3.5 text-sm font-bold text-white transition disabled:opacity-50"
            style={{ background: "#802641" }}>
            {busy ? "Signing in…" : "Sign In →"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs" style={{ color: "#8b95a2" }}>
          Not a delivery partner?{" "}
          <a href={APP_URLS.web} className="font-semibold" style={{ color: "#802641" }}>
            Customer portal →
          </a>
        </p>
      </div>

      <p className="mt-6 text-xs text-center text-white/30">
        © {new Date().getFullYear()} Shri Vishwanath Ayurved
      </p>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="flex flex-1 items-center justify-center min-h-screen" style={{ background: "#2a3b56" }}>
      <div className="text-white">Loading…</div>
    </main>}>
      <LoginForm />
    </Suspense>
  );
}
