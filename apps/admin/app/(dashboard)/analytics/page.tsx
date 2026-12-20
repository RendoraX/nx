'use client';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/admin.api';
import { Card, ErrorState, Skeleton, StatCard, Td, Th, EmptyState } from '@/components/admin-ui';
import { OrdersChart, RevenueChart, StatusBars } from '@/components/dashboard/overview-charts';
import { apiError, inr } from '@/lib/format';
import { IndianRupee, Receipt, ShoppingCart, Ticket, Users, XCircle } from 'lucide-react';

const RANGES = [
  { d: 7, l: 'Last 7 days' },
  { d: 30, l: 'Last 30 days' },
  { d: 90, l: 'Last 90 days' },
  { d: 365, l: 'Last 12 months' },
];

export default function AnalyticsPage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['overview', days], queryFn: () => adminApi.overview(days) });
  if (error) return <ErrorState message={apiError(error)} onRetry={() => refetch()} />;

  const cancelled = data?.series.reduce((n: number, p: any) => n + p.cancelled, 0) ?? 0;
  const cancelRate = data && data.range.orders + cancelled > 0 ? (cancelled / (data.range.orders + cancelled)) * 100 : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="range" className="text-xs font-semibold text-gray-600">Period</label>
        <select id="range" value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold">
          {RANGES.map((r) => <option key={r.d} value={r.d}>{r.l}</option>)}
        </select>
        <span className="text-[11px] text-gray-500">Days are Indian Standard Time. Revenue counts captured payments only (online paid or COD collected).</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {isLoading || !data ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />) : (
          <>
            <StatCard label="Revenue" value={inr(data.range.revenue, 0)} icon={IndianRupee} tone="emerald" />
            <StatCard label="Order value" value={inr(data.range.bookedValue, 0)} hint="all non-cancelled" icon={Receipt} />
            <StatCard label="Orders" value={data.range.orders} hint={`${data.range.paidOrders} paid`} icon={ShoppingCart} tone="sky" />
            <StatCard label="Avg. order value" value={inr(data.range.averageOrderValue, 0)} icon={Receipt} tone="violet" />
            <StatCard label="Discounts given" value={inr(data.range.discountsGiven, 0)} icon={Ticket} tone="amber" />
            <StatCard label="Cancellation rate" value={`${cancelRate.toFixed(1)}%`} hint={`${cancelled} cancelled`} icon={XCircle} tone="rose" />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Revenue per day">{isLoading || !data ? <Skeleton className="h-64" /> : <RevenueChart data={data.series} />}</Card>
        <Card title="Orders per day (green) and cancellations (red)">{isLoading || !data ? <Skeleton className="h-56" /> : <OrdersChart data={data.series} />}</Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Order pipeline (all time)">{isLoading || !data ? <Skeleton className="h-56" /> : <StatusBars counts={data.statusCounts} />}</Card>
        <Card title="Payments in period">
          {isLoading || !data ? <Skeleton className="h-40" /> : data.paymentSplit.length === 0 ? <EmptyState title="No payments" /> : (
            <table className="w-full">
              <thead><tr><Th className="px-0">Method</Th><Th className="px-0">Status</Th><Th className="px-0 text-right">Count</Th><Th className="px-0 text-right">Amount</Th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {data.paymentSplit.map((p: any) => (
                  <tr key={p.provider + p.status}><Td className="px-0">{p.provider === 'COD' ? 'Cash on delivery' : 'Online (Razorpay)'}</Td><Td className="px-0">{p.status}</Td><Td className="px-0 text-right">{p.count}</Td><Td className="px-0 text-right">{inr(p.amount, 0)}</Td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Top products">
          {isLoading || !data ? <Skeleton className="h-40" /> : data.bestSellers.length === 0 ? <EmptyState title="No sales in this period" /> : (
            <table className="w-full">
              <thead><tr><Th className="px-0">Product</Th><Th className="px-0 text-right">Units</Th><Th className="px-0 text-right">Sales</Th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {data.bestSellers.map((p: any) => <tr key={p.productId}><Td className="px-0">{p.name}</Td><Td className="px-0 text-right">{p.units}</Td><Td className="px-0 text-right">{inr(p.sales, 0)}</Td></tr>)}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      {data && (
        <Card title="Customers">
          <div className="flex flex-wrap gap-6 text-xs">
            <div className="flex items-center gap-2"><Users className="h-4 w-4 text-violet-600" /> <b>{data.totals.customers}</b> registered customers</div>
            <div><b>{data.range.newCustomers}</b> joined in this period</div>
          </div>
        </Card>
      )}
    </div>
  );
}
