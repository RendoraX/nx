"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, FAILED_REASONS, inr, mapsLink, STATUS_LABEL, type Delivery } from "@/lib/api";
import { AppHeader, BottomNav, useProfile } from "@/components/AppShell";

// ─── OTP digit input ─────────────────────────────────────────────────────────

function OtpInput({ value, onChange, disabled }: { value: string; onChange: (v: string) => void; disabled: boolean }) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = value.padEnd(6, "").slice(0, 6).split("");

  function set(i: number, digit: string) {
    const next = digits.map((d, idx) => (idx === i ? digit : d)).join("");
    onChange(next.slice(0, 6));
    if (digit && i < 5) setTimeout(() => inputs.current[i + 1]?.focus(), 0);
  }

  function handleChange(i: number, v: string) {
    // Handle multi-char input (some Android keyboards send full string)
    const cleaned = v.replace(/\D/g, "");
    if (cleaned.length > 1) {
      // Auto-fill all boxes from current position
      const filled = (value.slice(0, i) + cleaned).slice(0, 6);
      onChange(filled.padEnd(6, "").slice(0, 6));
      const nextFocus = Math.min(i + cleaned.length, 5);
      setTimeout(() => inputs.current[nextFocus]?.focus(), 0);
      return;
    }
    set(i, cleaned.slice(-1));
  }

  function handleKeyDown(i: number, e: React.KeyboardEvent) {
    if (e.key === "Backspace") {
      if (!digits[i] && i > 0) {
        inputs.current[i - 1]?.focus();
        set(i - 1, "");
      } else {
        set(i, "");
      }
    }
    if (e.key === "ArrowLeft" && i > 0) inputs.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 5) inputs.current[i + 1]?.focus();
  }

  function handlePaste(e: React.ClipboardEvent) {
    e.preventDefault();
    const paste = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (paste) {
      onChange(paste.padEnd(6, "").slice(0, 6));
      setTimeout(() => inputs.current[Math.min(paste.length, 5)]?.focus(), 0);
    }
  }

  return (
    <div className="my-5">
      {/* Six individual digit boxes */}
      <div className="flex gap-2 justify-center">
        {Array.from({ length: 6 }).map((_, i) => (
          <input
            key={i}
            ref={(el) => { inputs.current[i] = el; }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            disabled={disabled}
            value={digits[i] ?? ""}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onFocus={(e) => { e.target.select(); }}
            onPaste={handlePaste}
            style={{
              width: "calc((100% - 20px) / 6)",
              maxWidth: "52px",
              minWidth: "36px",
              height: "56px",
              textAlign: "center",
              fontSize: "24px",
              fontWeight: "bold",
              borderRadius: "12px",
              border: `2px solid ${digits[i] ? "#802641" : "#d1d5db"}`,
              background: digits[i] ? "#fff0f4" : "white",
              color: "#1a1a2e",
              outline: "none",
              caretColor: "transparent",
            }}
          />
        ))}
      </div>
      {/* Fallback single input for problem devices */}
      <div className="mt-3 px-1">
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="Or type all 6 digits here"
          maxLength={6}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
          className="w-full rounded-xl px-4 py-2.5 text-center text-lg font-mono outline-none"
          style={{
            border: "1.5px solid #e5e7eb",
            background: "#f9fafb",
            color: "#1a1a2e",
            letterSpacing: "0.3em",
          }}
        />
      </div>
    </div>
  );
}

// ─── Status step progress bar ─────────────────────────────────────────────────

const STEPS = [
  { key: "SHIPPED",          icon: "📦", label: "Picked up" },
  { key: "OUT_FOR_DELIVERY", icon: "🚚", label: "On the way" },
  { key: "ARRIVED",          icon: "🏠", label: "Arrived" },
  { key: "DELIVERED",        icon: "✅", label: "Delivered" },
];

function StepProgress({ status }: { status: string }) {
  const idx = STEPS.findIndex((s) => s.key === status);
  return (
    <div className="flex items-center justify-between px-2 py-3">
      {STEPS.map((s, i) => {
        const done = i < idx;
        const active = i === idx;
        return (
          <div key={s.key} className="flex flex-col items-center gap-1 flex-1">
            <div className="relative flex flex-col items-center w-full">
              {/* connector line */}
              {i < STEPS.length - 1 && (
                <div className="absolute top-4 left-1/2 w-full h-0.5 z-0"
                  style={{ background: done ? "#802641" : "#e5e7eb" }} />
              )}
              <div className="relative z-10 h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold"
                style={{
                  background: done || active ? "#802641" : "white",
                  border: `2px solid ${done || active ? "#802641" : "#e5e7eb"}`,
                  color: done || active ? "white" : "#8b95a2",
                }}>
                {done ? "✓" : s.icon}
              </div>
            </div>
            <span className="text-[10px] text-center leading-tight"
              style={{ color: active ? "#802641" : done ? "#2a3b56" : "#8b95a2", fontWeight: active || done ? 600 : 400 }}>
              {s.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function DeliveryDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { profile } = useProfile();
  const [d, setD] = useState<Delivery | null>(null);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // Failed attempt form
  const [showFail, setShowFail] = useState(false);
  const [reason, setReason] = useState(FAILED_REASONS[0].value);
  const [failNote, setFailNote] = useState("");

  // OTP state
  const [otpValue, setOtpValue] = useState("");
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [otpSuccess, setOtpSuccess] = useState(false);
  const [attemptsLeft, setAttemptsLeft] = useState(5);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMsg, setResendMsg] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const load = useCallback(async () => {
    try {
      const r = await api<{ delivery: Delivery }>(`/api/delivery/orders/${id}`);
      setD(r.delivery);
      setPageError("");
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return router.replace("/login");
      setPageError(e instanceof ApiError && e.status === 404 ? "This delivery is not assigned to you." : "Could not load delivery.");
    }
  }, [id, router]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh until delivered/cancelled
  useEffect(() => {
    if (!d || ["DELIVERED", "CANCELLED"].includes(d.order.status)) return;
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [d?.order.status, load]);

  async function run(path: string, body?: object) {
    setBusy(true);
    setNotice("");
    try {
      await api(`/api/delivery/${id}/${path}`, { method: "PATCH", body: JSON.stringify(body ?? {}) });
      if (path === "decline") return router.replace("/dashboard");
      if (path === "arrived") setNotice("📍 Arrival recorded — ask the customer for their OTP.");
      else setNotice("✅ Updated.");
      setShowFail(false);
      setFailNote("");
      await load();
    } catch (e) {
      setNotice(e instanceof ApiError ? e.message : "Update failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp() {
    if (otpValue.length !== 6) { setOtpError("Enter the complete 6-digit OTP."); return; }
    setOtpBusy(true);
    setOtpError("");
    try {
      await api(`/api/delivery/${id}/verify-otp`, { method: "PATCH", body: JSON.stringify({ otp: otpValue }) });
      setOtpSuccess(true);
      await load();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : "Verification failed.";
      setOtpError(msg);
      setOtpValue("");
      if (e instanceof ApiError && e.code === "OTP_WRONG") {
        setAttemptsLeft((n) => Math.max(0, n - 1));
      }
    } finally {
      setOtpBusy(false);
    }
  }

  async function handleResendOtp() {
    setResendBusy(true);
    setResendMsg("");
    setOtpError("");
    setOtpValue("");
    try {
      await api(`/api/delivery/${id}/resend-customer-otp`, { method: "POST", body: "{}" });
      setResendMsg("✅ OTP resent to customer's phone.");
      setResendCooldown(60);
      const timer = setInterval(() => {
        setResendCooldown((n) => {
          if (n <= 1) { clearInterval(timer); return 0; }
          return n - 1;
        });
      }, 1000);
    } catch (e) {
      setResendMsg(e instanceof ApiError ? e.message : "Could not resend OTP. Ask customer to open the app.");
    } finally {
      setResendBusy(false);
    }
  }

  if (pageError) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader profile={profile} title="Delivery Detail" />
        <main className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="text-5xl mb-4">❌</div>
          <p className="text-center font-semibold" style={{ color: "#2a3b56" }}>{pageError}</p>
          <button onClick={() => router.back()} className="mt-6 rounded-xl px-6 py-3 text-sm font-semibold text-white" style={{ background: "#2a3b56" }}>← Go Back</button>
        </main>
        <BottomNav />
      </div>
    );
  }

  if (!d) {
    return (
      <div className="flex flex-col min-h-screen">
        <AppHeader profile={profile} title="Delivery Detail" />
        <main className="flex-1 p-4 space-y-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl" style={{ background: "#e5e7eb" }} />)}
        </main>
        <BottomNav />
      </div>
    );
  }

  const a = d.order.Address;
  const status = d.order.status;
  const isDelivered = status === "DELIVERED";
  const isArrived = status === "ARRIVED";
  const isCancelled = status === "CANCELLED";
  const cod = Number(d.order.collectAmount) > 0;

  return (
    <div className="flex flex-col min-h-screen pb-24">
      <AppHeader profile={profile} title={`Order #${d.orderId.slice(-8).toUpperCase()}`} />

      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 space-y-3">

        {/* ── DELIVERED ────────────────────────────────────────────────── */}
        {(isDelivered || otpSuccess) && (
          <div className="rounded-2xl p-6 text-center" style={{ background: "#f0fdf4", border: "2px solid #16a34a" }}>
            <div className="text-5xl mb-2">✅</div>
            <p className="text-xl font-bold" style={{ color: "#15803d" }}>Delivery Completed!</p>
            <p className="text-sm mt-1" style={{ color: "#166534" }}>Order handed over and confirmed.</p>
            <button onClick={() => router.replace("/dashboard")}
              className="mt-4 rounded-xl px-6 py-2.5 text-sm font-semibold text-white"
              style={{ background: "#16a34a" }}>
              Back to Dashboard
            </button>
          </div>
        )}

        {/* ── Status progress bar ───────────────────────────────────────── */}
        {!isDelivered && !otpSuccess && !isCancelled && (
          <div className="rounded-2xl bg-white shadow-sm px-4">
            <StepProgress status={status} />
          </div>
        )}

        {/* Notice banner */}
        {notice && (
          <div className="rounded-2xl px-4 py-3 text-sm font-medium" style={{ background: "#fef3c7", color: "#92400e" }}>
            {notice}
          </div>
        )}

        {/* ── ARRIVED: OTP Verification section ────────────────────────── */}
        {isArrived && !otpSuccess && (
          <div className="rounded-2xl bg-white shadow-sm overflow-hidden">
            {/* Banner */}
            <div className="px-5 pt-5 pb-4" style={{ background: "linear-gradient(135deg, #802641 0%, #a03255 100%)" }}>
              <div className="flex items-center gap-3">
                <span className="text-3xl">🏠</span>
                <div>
                  <p className="font-bold text-white text-lg leading-tight">You've Arrived!</p>
                  <p className="text-white/80 text-xs mt-0.5">Ask the customer for their 6-digit OTP</p>
                </div>
              </div>
            </div>

            {/* OTP input area */}
            <div className="px-5 py-5">
              <p className="text-center text-sm font-semibold mb-1" style={{ color: "#2a3b56" }}>Enter Customer OTP</p>
              <p className="text-center text-xs" style={{ color: "#8b95a2" }}>
                The customer opens their app → taps "View OTP" → reads it to you
              </p>

              <OtpInput value={otpValue} onChange={setOtpValue} disabled={otpBusy} />

              {otpError && (
                <div className="mb-3 rounded-xl px-4 py-2.5 text-sm text-center" style={{ background: "#fee2e2", color: "#b91c1c" }}>
                  ❌ {otpError}
                  {attemptsLeft < 5 && attemptsLeft > 0 && (
                    <span className="block text-xs mt-0.5">{attemptsLeft} attempt{attemptsLeft !== 1 ? "s" : ""} remaining</span>
                  )}
                </div>
              )}

              <button
                disabled={otpBusy || otpValue.length !== 6}
                onClick={handleVerifyOtp}
                className="w-full rounded-xl py-3.5 text-base font-bold text-white transition disabled:opacity-40"
                style={{ background: otpValue.length === 6 ? "#802641" : "#8b95a2" }}>
                {otpBusy ? "Verifying…" : "Verify & Complete Delivery"}
              </button>

              {/* Resend OTP */}
              <div className="mt-4 text-center">
                {resendMsg && (
                  <p className="text-xs mb-2 rounded-xl px-3 py-2"
                    style={{ background: resendMsg.startsWith("✅") ? "#f0fdf4" : "#fef3c7",
                             color: resendMsg.startsWith("✅") ? "#15803d" : "#92400e" }}>
                    {resendMsg}
                  </p>
                )}
                <button
                  disabled={resendBusy || resendCooldown > 0}
                  onClick={handleResendOtp}
                  className="text-sm font-semibold disabled:opacity-40"
                  style={{ color: "#802641" }}>
                  {resendBusy ? "Resending…" : resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : "📲 Resend OTP to Customer"}
                </button>
                <p className="text-xs mt-2" style={{ color: "#8b95a2" }}>
                  💡 OTP is shown in the customer's app and also sent to their phone.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── Customer & Address card ───────────────────────────────────── */}
        {!isDelivered && !otpSuccess && (
          <div className="rounded-2xl bg-white shadow-sm p-4">
            <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "#8b95a2" }}>Deliver To</p>
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0"
                style={{ background: "#2a3b56" }}>
                {a.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold" style={{ color: "#1a1a2e" }}>{a.fullName}</p>
                <p className="text-sm mt-0.5" style={{ color: "#6b7280" }}>{a.line1}{a.line2 ? `, ${a.line2}` : ""}</p>
                <p className="text-sm" style={{ color: "#6b7280" }}>PIN {a.postalCode}</p>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={`tel:${a.phone}`}
                className="flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold"
                style={{ border: "2px solid #2a3b56", color: "#2a3b56" }}>
                📞 {a.phone}
              </a>
              <a href={mapsLink(a)} target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold text-white"
                style={{ background: "#2a3b56" }}>
                🗺️ Navigate
              </a>
            </div>
          </div>
        )}

        {/* ── Order items ───────────────────────────────────────────────── */}
        {!isDelivered && !otpSuccess && (
          <div className="rounded-2xl bg-white shadow-sm p-4">
            <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "#8b95a2" }}>Items</p>
            {d.order.type === "KIT" && d.order.kitName && (
              <p className="mb-2 text-sm font-medium" style={{ color: "#2a3b56" }}>Kit: {d.order.kitName}</p>
            )}
            <ul className="space-y-2">
              {d.order.items.map((it, i) => (
                <li key={i} className="flex items-center justify-between">
                  <span className="text-sm" style={{ color: "#1a1a2e" }}>{it.variant.product.name}
                    <span className="ml-1 text-xs" style={{ color: "#8b95a2" }}>({it.variant.size})</span>
                  </span>
                  <span className="text-sm font-semibold" style={{ color: "#2a3b56" }}>×{it.quantity}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 pt-3" style={{ borderTop: "1px solid #f3f4f6" }}>
              {cod ? (
                <div className="flex items-center justify-between rounded-xl px-3 py-2" style={{ background: "#fff7ed" }}>
                  <span className="text-sm font-semibold" style={{ color: "#b45309" }}>💵 Collect Cash (COD)</span>
                  <span className="text-lg font-bold" style={{ color: "#b45309" }}>{inr(d.order.collectAmount)}</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: "#f0fdf4" }}>
                  <span className="text-sm" style={{ color: "#15803d" }}>✅ Prepaid — nothing to collect</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Action buttons ────────────────────────────────────────────── */}
        {!isDelivered && !otpSuccess && !isCancelled && !isArrived && (
          <div className="space-y-2">
            {/* Accept / decline for new orders */}
            {!d.acceptedAt && ["CONFIRMED", "PACKED", "READY_FOR_DISPATCH"].includes(status) && (
              <div className="grid grid-cols-2 gap-2">
                <button disabled={busy} onClick={() => run("decline")}
                  className="rounded-xl py-3 text-sm font-bold transition disabled:opacity-50"
                  style={{ border: "2px solid #802641", color: "#802641", background: "transparent" }}>
                  Decline
                </button>
                <button disabled={busy} onClick={() => run("accept")}
                  className="rounded-xl py-3 text-sm font-bold text-white transition disabled:opacity-50"
                  style={{ background: "#802641" }}>
                  Accept
                </button>
              </div>
            )}

            {/* Pickup */}
            {status === "READY_FOR_DISPATCH" && d.acceptedAt && (
              <button disabled={busy} onClick={() => run("pickup")}
                className="w-full rounded-xl py-3.5 text-base font-bold text-white transition disabled:opacity-50"
                style={{ background: "#802641" }}>
                {busy ? "Updating…" : "📦  Mark Picked Up"}
              </button>
            )}

            {/* Start delivery */}
            {status === "SHIPPED" && (
              <button disabled={busy} onClick={() => run("out-for-delivery")}
                className="w-full rounded-xl py-3.5 text-base font-bold text-white transition disabled:opacity-50"
                style={{ background: "#802641" }}>
                {busy ? "Updating…" : "🚚  Start Delivery"}
              </button>
            )}

            {/* Arrived + couldn't deliver */}
            {status === "OUT_FOR_DELIVERY" && (
              <div className="space-y-2">
                <button disabled={busy} onClick={() => run("arrived")}
                  className="w-full rounded-xl py-3.5 text-base font-bold text-white transition disabled:opacity-50"
                  style={{ background: "#802641" }}>
                  {busy ? "Updating…" : "🏠  I've Reached the Location"}
                </button>
                {!showFail && (
                  <button disabled={busy} onClick={() => setShowFail(true)}
                    className="w-full rounded-xl py-3 text-sm font-semibold transition"
                    style={{ border: "2px solid #dc2626", color: "#dc2626", background: "transparent" }}>
                    Couldn't Deliver
                  </button>
                )}
              </div>
            )}

            {/* Waiting notice */}
            {["CONFIRMED", "PACKED"].includes(status) && (
              <div className="rounded-2xl px-4 py-3 text-sm text-center" style={{ background: "#f8fafc", color: "#64748b", border: "1px solid #e2e8f0" }}>
                ⏳ Store is preparing this order. You'll be notified when it's ready.
              </div>
            )}
          </div>
        )}

        {/* ── Failed attempt form ───────────────────────────────────────── */}
        {showFail && (
          <div className="rounded-2xl bg-white shadow-sm p-4" style={{ border: "2px solid #fee2e2" }}>
            <p className="font-semibold mb-3" style={{ color: "#b91c1c" }}>Report Failed Attempt</p>
            <label className="block text-xs font-semibold mb-1" style={{ color: "#2a3b56" }}>Reason</label>
            <select value={reason} onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl px-3 py-2.5 text-sm mb-3 outline-none"
              style={{ border: "1.5px solid #e5e7eb", background: "white" }}>
              {FAILED_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
            <label className="block text-xs font-semibold mb-1" style={{ color: "#2a3b56" }}>Note (optional)</label>
            <textarea maxLength={300} value={failNote} onChange={(e) => setFailNote(e.target.value)}
              className="w-full rounded-xl px-3 py-2.5 text-sm outline-none resize-none"
              style={{ border: "1.5px solid #e5e7eb", background: "white" }} rows={2} />
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => setShowFail(false)} className="rounded-xl py-2.5 text-sm font-semibold"
                style={{ border: "1.5px solid #e5e7eb", color: "#6b7280" }}>Cancel</button>
              <button disabled={busy} onClick={() => run("failed", { reason, note: failNote })}
                className="rounded-xl py-2.5 text-sm font-bold text-white disabled:opacity-50"
                style={{ background: "#dc2626" }}>
                {busy ? "Submitting…" : "Submit"}
              </button>
            </div>
          </div>
        )}

        {/* ── Status timeline ───────────────────────────────────────────── */}
        {d.order.statusHistory && d.order.statusHistory.length > 0 && (
          <div className="rounded-2xl bg-white shadow-sm p-4">
            <p className="text-xs font-semibold uppercase tracking-wide mb-3" style={{ color: "#8b95a2" }}>Timeline</p>
            <ol className="space-y-3 relative">
              <div className="absolute left-3 top-2 bottom-2 w-0.5" style={{ background: "#e5e7eb" }} />
              {d.order.statusHistory.map((h, i) => (
                <li key={i} className="flex items-start gap-3 pl-7 relative">
                  <div className="absolute left-1 top-1 h-4 w-4 rounded-full border-2 flex-shrink-0"
                    style={{ background: i === 0 ? "#802641" : "white", borderColor: i === 0 ? "#802641" : "#e5e7eb" }} />
                  <div>
                    <p className="text-sm font-semibold" style={{ color: "#1a1a2e" }}>{STATUS_LABEL[h.status] ?? h.status}</p>
                    <p className="text-xs" style={{ color: "#8b95a2" }}>{new Date(h.createdAt).toLocaleString("en-IN")}</p>
                    {h.note && <p className="text-xs mt-0.5" style={{ color: "#6b7280" }}>{h.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}

      </main>
      <BottomNav />
    </div>
  );
}
