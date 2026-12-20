"use client";

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { inr, inrShort, ORDER_STATUS_LABEL } from "@/lib/format";

type Point = { date: string; orders: number; revenue: number; booked: number; cancelled: number };

const axis = { fontSize: 11, fill: "#6b7280" };
const label = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "2-digit", month: "short" });

export function RevenueChart({ data }: { data: Point[] }) {
  return (
    <div className="h-64 w-full" role="img" aria-label="Revenue and order value per day">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#059669" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#f3f4f6" vertical={false} />
          <XAxis dataKey="date" tickFormatter={label} tick={axis} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickFormatter={(v) => inrShort(v)} tick={axis} tickLine={false} axisLine={false} width={64} />
          <Tooltip
            formatter={(v: any, name: any) => [inr(v), name === "revenue" ? "Revenue (paid)" : "Order value"]}
            labelFormatter={(l: any) => label(String(l))}
            contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e5e7eb" }}
          />
          <Area type="monotone" dataKey="booked" stroke="#9ca3af" strokeDasharray="4 4" fill="none" strokeWidth={1.5} />
          <Area type="monotone" dataKey="revenue" stroke="#059669" fill="url(#rev)" strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function OrdersChart({ data }: { data: Point[] }) {
  return (
    <div className="h-56 w-full" role="img" aria-label="Orders per day">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke="#f3f4f6" vertical={false} />
          <XAxis dataKey="date" tickFormatter={label} tick={axis} tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis allowDecimals={false} tick={axis} tickLine={false} axisLine={false} width={32} />
          <Tooltip
            formatter={(v: any, name: any) => [v, name === "orders" ? "Orders" : "Cancelled"]}
            labelFormatter={(l: any) => label(String(l))}
            contentStyle={{ fontSize: 12, borderRadius: 8, borderColor: "#e5e7eb" }}
          />
          <Bar dataKey="orders" fill="#059669" radius={[3, 3, 0, 0]} maxBarSize={28} />
          <Bar dataKey="cancelled" fill="#fda4af" radius={[3, 3, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusBars({ counts }: { counts: Record<string, number> }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0) || 1;
  const order = ["PENDING", "CONFIRMED", "PACKED", "READY_FOR_DISPATCH", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];
  const colors: Record<string, string> = {
    PENDING: "bg-amber-400",
    CONFIRMED: "bg-sky-500",
    PACKED: "bg-indigo-500",
    READY_FOR_DISPATCH: "bg-violet-500",
    SHIPPED: "bg-teal-500",
    OUT_FOR_DELIVERY: "bg-cyan-500",
    DELIVERED: "bg-emerald-600",
    CANCELLED: "bg-rose-400",
  };
  return (
    <ul className="space-y-2.5">
      {order.map((s) => (
        <li key={s}>
          <div className="mb-1 flex justify-between text-[11px]">
            <span className="text-gray-600">{ORDER_STATUS_LABEL[s]}</span>
            <span className="font-semibold text-gray-900">{counts[s] ?? 0}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
            <div className={`h-full rounded-full ${colors[s]}`} style={{ width: `${((counts[s] ?? 0) / total) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
