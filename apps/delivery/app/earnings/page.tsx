"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { AppHeader, BottomNav, StatCard, useProfile } from "@/components/AppShell";

export default function EarningsPage() {
  const router = useRouter();
  const { profile, error } = useProfile();

  if (error) return (
    <div className="flex flex-col min-h-screen">
      <AppHeader profile={profile} title="Earnings" />
      <main className="flex-1 flex items-center justify-center p-6 text-center">
        <p style={{ color: "#6b7280" }}>Could not load earnings.</p>
      </main>
      <BottomNav />
    </div>
  );

  const c = profile?.counts;

  return (
    <div className="flex flex-col min-h-screen pb-20">
      <AppHeader profile={profile} title="Earnings" />
      <main className="mx-auto w-full max-w-lg flex-1 px-4 pt-4 space-y-4">

        {/* Summary cards */}
        {!c ? (
          <div className="grid grid-cols-2 gap-3">{[1,2,3,4].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl" style={{ background: "#e5e7eb" }} />)}</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <StatCard label="Total Delivered" value={c.completed} color="#802641" sub="all time" />
              <StatCard label="Today" value={c.deliveredToday} color="#2a3b56" sub="delivered" />
              <StatCard label="Active" value={c.active} color="#f59e0b" sub="on road" />
              <StatCard label="Cancelled" value={c.cancelled} color="#6b7280" sub="all time" />
            </div>

            <div className="rounded-2xl bg-white shadow-sm p-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide mb-1" style={{ color: "#8b95a2" }}>Performance</p>
              {c.total > 0 ? (
                <>
                  <p className="text-4xl font-bold" style={{ color: "#2a3b56" }}>
                    {Math.round((c.completed / c.total) * 100)}%
                  </p>
                  <p className="text-sm mt-1" style={{ color: "#8b95a2" }}>Delivery success rate</p>
                  {/* Simple bar */}
                  <div className="mt-4 h-3 rounded-full overflow-hidden" style={{ background: "#e5e7eb" }}>
                    <div className="h-full rounded-full transition-all"
                      style={{ width: `${Math.round((c.completed / c.total) * 100)}%`, background: "#802641" }} />
                  </div>
                </>
              ) : (
                <p className="text-sm" style={{ color: "#8b95a2" }}>Complete your first delivery to see stats.</p>
              )}
            </div>

            <div className="rounded-2xl bg-white shadow-sm p-4" style={{ border: "2px dashed #e5e7eb" }}>
              <p className="text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: "#8b95a2" }}>Breakdown</p>
              {[
                { label: "Requests received", value: c.requests + c.active + c.completed + c.cancelled },
                { label: "Successfully delivered", value: c.completed, color: "#15803d" },
                { label: "Cancelled / returned", value: c.cancelled, color: "#b91c1c" },
                { label: "Currently active", value: c.active, color: "#b45309" },
              ].map(({ label, value, color }) => (
                <div key={label} className="flex justify-between items-center py-2" style={{ borderBottom: "1px solid #f3f4f6" }}>
                  <span className="text-sm" style={{ color: "#6b7280" }}>{label}</span>
                  <span className="text-sm font-bold" style={{ color: color ?? "#2a3b56" }}>{value}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
