"use client";

import React, { useEffect } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Inbox, Loader2, X } from "lucide-react";
import { COUPON_TONE, ORDER_STATUS_LABEL, ORDER_STATUS_TONE, PAYMENT_TONE } from "@/lib/format";

// Small, consistent building blocks for admin pages (same look as the existing admin screens).

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b border-gray-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="text-base font-bold text-gray-900">{title}</h2>
        {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "gray",
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "gray" | "emerald" | "amber" | "rose" | "sky" | "violet";
  onClick?: () => void;
}) {
  const tones: Record<string, string> = {
    gray: "bg-gray-50 text-gray-600 border-gray-100",
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-100",
    amber: "bg-amber-50 text-amber-700 border-amber-100",
    rose: "bg-rose-50 text-rose-700 border-rose-100",
    sky: "bg-sky-50 text-sky-700 border-sky-100",
    violet: "bg-violet-50 text-violet-700 border-violet-100",
  };
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`flex items-start justify-between rounded-xl border border-gray-200 bg-white p-4 text-left shadow-2xs ${onClick ? "cursor-pointer transition hover:border-emerald-300" : ""}`}
    >
      <div className="min-w-0">
        <span className="block text-[10px] font-bold uppercase tracking-wider text-gray-400">{label}</span>
        <span className="mt-1 block truncate text-xl font-bold text-gray-900">{value}</span>
        {hint && <span className="mt-0.5 block text-[11px] text-gray-500">{hint}</span>}
      </div>
      {Icon && (
        <div className={`rounded-lg border p-2 ${tones[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
      )}
    </Tag>
  );
}

export function Card({ title, actions, children, className = "", id }: { title?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-6 rounded-xl border border-gray-200 bg-white shadow-2xs ${className}`}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3">
          {title && <h3 className="text-xs font-bold uppercase tracking-wider text-gray-700">{title}</h3>}
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

const pill = "inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold";

export function OrderStatusBadge({ status }: { status: string }) {
  return <span className={`${pill} ${ORDER_STATUS_TONE[status] ?? "bg-gray-50 text-gray-700 border-gray-200"}`}>{ORDER_STATUS_LABEL[status] ?? status}</span>;
}
export function PaymentBadge({ status, provider }: { status?: string; provider?: string }) {
  if (!status) return <span className="text-gray-400">—</span>;
  return (
    <span className={`${pill} ${PAYMENT_TONE[status] ?? "bg-gray-50 text-gray-700 border-gray-200"}`}>
      {provider === "COD" ? "COD · " : provider === "RAZORPAY" ? "Online · " : ""}
      {status === "SUCCESS" ? "Paid" : status.charAt(0) + status.slice(1).toLowerCase()}
    </span>
  );
}
export function CouponBadge({ status }: { status: string }) {
  return <span className={`${pill} ${COUPON_TONE[status] ?? ""}`}>{status.charAt(0) + status.slice(1).toLowerCase()}</span>;
}
export function Pill({ children, tone = "gray" }: { children: React.ReactNode; tone?: "gray" | "emerald" | "rose" | "amber" | "sky" }) {
  const t: Record<string, string> = {
    gray: "bg-gray-50 text-gray-700 border-gray-200",
    emerald: "bg-emerald-50 text-emerald-800 border-emerald-200",
    rose: "bg-rose-50 text-rose-700 border-rose-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    sky: "bg-sky-50 text-sky-800 border-sky-200",
  };
  return <span className={`${pill} ${t[tone]}`}>{children}</span>;
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-gray-100 ${className}`} />;
}

export function TableSkeleton({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((__, c) => (
            <Skeleton key={c} className="h-4" />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
      <Inbox className="h-8 w-8 text-gray-300" />
      <p className="text-sm font-semibold text-gray-700">{title}</p>
      {message && <p className="max-w-sm text-xs text-gray-500">{message}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-8 text-center">
      <AlertTriangle className="h-6 w-6 text-rose-500" />
      <p className="text-xs font-medium text-rose-700">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100">
          Try again
        </button>
      )}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  loading,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; loading?: boolean }) {
  const v: Record<string, string> = {
    primary: "bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600",
    secondary: "bg-white text-gray-700 hover:bg-gray-50 border-gray-200",
    danger: "bg-rose-600 text-white hover:bg-rose-700 border-rose-600",
    ghost: "bg-transparent text-gray-600 hover:bg-gray-100 border-transparent",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold shadow-2xs transition disabled:cursor-not-allowed disabled:opacity-50 ${v[variant]} ${className}`}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {children}
    </button>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className={`flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3">
          <h3 className="text-sm font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4 text-xs">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-gray-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  danger,
  loading,
  onConfirm,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onClose: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "primary"} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-gray-700">
        <div>{message}</div>
        {children}
      </div>
    </Modal>
  );
}

export function Pagination({ page, total, limit, onPage }: { page: number; total: number; limit: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;
  return (
    <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2 text-xs text-gray-500">
      <span>
        Page {page} of {pages} · {total} total
      </span>
      <div className="flex gap-1">
        <Button variant="secondary" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-3.5 w-3.5" />
        </Button>
        <Button variant="secondary" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export const inputCls =
  "w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs text-gray-800 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";
export const labelCls = "mb-1 block text-[11px] font-semibold text-gray-600";

export function SearchInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className={`${inputCls} sm:max-w-xs`} />
  );
}

export function Th({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <th className={`whitespace-nowrap px-4 py-2.5 text-left text-[10px] font-bold uppercase tracking-wider text-gray-500 ${className}`}>{children}</th>;
}
export function Td({ children, className = "" }: { children?: React.ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-middle text-xs text-gray-700 ${className}`}>{children}</td>;
}
