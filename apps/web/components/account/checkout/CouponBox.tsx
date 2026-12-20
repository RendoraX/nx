"use client";

import { useState } from "react";
import { Loader2, Tag, X } from "lucide-react";
import api from "@/lib/axios";

export interface AppliedCoupon {
  code: string;
  name: string;
  description?: string | null;
  discount: number; // rupees, as calculated by the server for the current cart
}

/**
 * Coupon entry for checkout. The discount shown is the server's preview for the current cart;
 * the server recalculates it again when the order is placed.
 */
export default function CouponBox({
  applied,
  onApplied,
  disabled,
  t = (s: string) => s,
}: {
  applied: AppliedCoupon | null;
  onApplied: (c: AppliedCoupon | null) => void;
  disabled?: boolean;
  t?: (s: string) => string;
}) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply(e?: React.FormEvent) {
    e?.preventDefault();
    const value = code.trim();
    if (!value) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.post("/api/coupons/validate", { code: value });
      onApplied(res.data.coupon);
      setCode("");
    } catch (err: any) {
      onApplied(null);
      setError(err?.response?.data?.message ?? t("Could not apply this coupon."));
    } finally {
      setLoading(false);
    }
  }

  if (applied) {
    return (
      <div className="flex items-start justify-between gap-2 rounded-xl border border-[#C89B3C]/40 bg-[#C89B3C]/10 p-3 text-xs">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-mono font-bold text-[#C89B3C]">
            <Tag className="h-3.5 w-3.5" /> {applied.code}
          </p>
          <p className="mt-0.5 text-[#FCFAF7]/80">{applied.description || applied.name}</p>
        </div>
        <button
          type="button"
          onClick={() => onApplied(null)}
          aria-label={t("Remove coupon")}
          className="rounded-md p-1 text-[#FCFAF7]/70 hover:bg-[#FCFAF7]/10 hover:text-[#FCFAF7]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={apply} className="space-y-1.5">
      <label htmlFor="coupon" className="block text-[9px] font-mono uppercase tracking-wider text-[#C89B3C]">
        {t("Coupon code")}
      </label>
      <div className="flex gap-2">
        <input
          id="coupon"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder={t("Enter code")}
          autoComplete="off"
          disabled={disabled || loading}
          className="min-w-0 flex-1 rounded-lg border border-[#FCFAF7]/20 bg-[#FCFAF7]/5 px-3 py-2 font-mono text-xs uppercase text-[#FCFAF7] placeholder:text-[#FCFAF7]/40 outline-none focus:border-[#C89B3C]"
        />
        <button
          type="submit"
          disabled={disabled || loading || !code.trim()}
          className="inline-flex items-center gap-1 rounded-lg bg-[#C89B3C] px-3 py-2 text-xs font-semibold text-[#1B3B2B] disabled:opacity-50"
        >
          {loading && <Loader2 className="h-3 w-3 animate-spin" />}
          {t("Apply")}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[11px] text-[#ffb4a8]">
          {error}
        </p>
      )}
    </form>
  );
}
