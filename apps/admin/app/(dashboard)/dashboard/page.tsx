'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  IndianRupee, ShoppingCart, Users, Package, Truck, Ticket, Clock, CheckCircle2, Loader, PackageCheck,
  Navigation, XCircle, AlertTriangle, RefreshCw,
} from 'lucide-react';
import { adminApi } from '@/services/admin.api';
import { Card, EmptyState, ErrorState, OrderStatusBadge, PaymentBadge, Skeleton, StatCard, Td, Th, Button } from '@/components/admin-ui';
import { RevenueChart, StatusBars } from '@/components/dashboard/overview-charts';
import { apiError, dateTime, inr, inrShort, shortId } from '@/lib/format';

const RANGES = [7, 30, 90, 365];

export default function DashboardOverviewPage() {
  const router = useRouter();
  const [days, setDays] = useState(30);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['overview', days],
    queryFn: () => adminApi.overview(days),
    refetchInterval: 60_000,
  });

  if (error) return <ErrorState message={apiError(error, 'Could not load the dashboard.')} onRetry={() => refetch()} />;

  const s = data?.statusCounts ?? {};
  const go = (q: string) => router.push(`/orders?${q}`);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-500">
          Live figures from the store database{data ? ` · updated ${new Date(data.generatedAt).toLocaleTimeString('en-IN')}` : ''}.
        </p>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-gray-200 bg-white p-0.5" role="group" aria-label="Date range">
            {RANGES.map((r) => (
              <button
                key={r}
                onClick={() => setDays(r)}
                aria-pressed={days === r}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${days === r ? 'bg-emerald-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
              >
                {r === 365 ? '1y' : `${r}d`}
              </button>
            ))}
          </div>
          <Button variant="secondary" onClick={() => refetch()} aria-label="Refresh">
            <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Headline numbers */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        {isLoading || !data ? (
          Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)
        ) : (
          <>
            <StatCard label="Total revenue" value={inrShort(data.totals.revenue)} hint={`${inrShort(data.range.revenue)} in last ${days}d`} icon={IndianRupee} tone="emerald" />
            <StatCard label="Total orders" value={data.totals.orders} hint={`${data.range.orders} in last ${days}d`} icon={ShoppingCart} tone="sky" onClick={() => router.push('/orders')} />
            <StatCard label="Customers" value={data.totals.customers} hint={`+${data.range.newCustomers} new`} icon={Users} tone="violet" onClick={() => router.push('/users')} />
            <StatCard label="Products" value={data.totals.products} hint={`${data.totals.activeProducts} live in store`} icon={Package} onClick={() => router.push('/products')} />
            <StatCard label="Delivery partners" value={data.totals.deliveryPartners} hint={`${data.totals.availablePartners} on duty now`} icon={Truck} tone="sky" onClick={() => router.push('/delivery')} />
            <StatCard label="Active discounts" value={data.totals.activeDiscounts} hint={`${inrShort(data.range.discountsGiven)} given in ${days}d`} icon={Ticket} tone="amber" onClick={() => router.push('/coupons')} />
            <StatCard label="Today" value={inrShort(data.today.revenue)} hint={`${data.today.orders} order${data.today.orders === 1 ? "" : "s"} today`} icon={Clock} tone="emerald" />
          </>
        )}
      </div>

      {/* Order pipeline */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8" aria-label="Orders by stage">
        {[
          { k: 'PENDING', label: 'Pending', icon: Clock, tone: 'amber' as const },
          { k: 'CONFIRMED', label: 'Confirmed', icon: CheckCircle2, tone: 'sky' as const },
          { k: 'PACKED', label: 'Processing', icon: Loader, tone: 'violet' as const },
          { k: 'READY_FOR_DISPATCH', label: 'Ready to dispatch', icon: PackageCheck, tone: 'violet' as const },
          { k: 'SHIPPED', label: 'Picked up', icon: Truck, tone: 'sky' as const },
          { k: 'OUT_FOR_DELIVERY', label: 'Out for delivery', icon: Navigation, tone: 'sky' as const },
          { k: 'DELIVERED', label: 'Delivered', icon: CheckCircle2, tone: 'emerald' as const },
          { k: 'CANCELLED', label: 'Cancelled', icon: XCircle, tone: 'rose' as const },
        ].map((c) => (
          <button
            key={c.k}
            onClick={() => go(`status=${c.k}`)}
            className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left shadow-2xs transition hover:border-emerald-300"
          >
            <c.icon className={`h-4 w-4 shrink-0 ${c.tone === 'rose' ? 'text-rose-500' : c.tone === 'emerald' ? 'text-emerald-600' : c.tone === 'amber' ? 'text-amber-500' : c.tone === 'violet' ? 'text-violet-500' : 'text-sky-600'}`} />
            <span className="min-w-0">
              <span className="block text-lg font-bold leading-tight text-gray-900">{isLoading ? '…' : s[c.k] ?? 0}</span>
              <span className="block text-[11px] leading-tight text-gray-500">{c.label}</span>
            </span>
          </button>
        ))}
      </div>

      {data && data.totals.awaitingAssignment > 0 && (
        <button
          onClick={() => go('assignment=awaiting')}
          className="flex w-full items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-xs font-semibold text-amber-900 hover:bg-amber-100"
        >
          <AlertTriangle className="h-4 w-4" />
          {data.totals.awaitingAssignment} order{data.totals.awaitingAssignment > 1 ? 's are' : ' is'} ready for dispatch but no delivery partner is available. Assign manually →
        </button>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Revenue analytics" className="lg:col-span-2" actions={<span className="text-[11px] text-gray-500">Solid: paid · dashed: order value</span>}>
          {isLoading || !data ? <Skeleton className="h-64" /> : <RevenueChart data={data.series} />}
          {data && (
            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-gray-100 pt-3 text-xs">
              <div><span className="block text-gray-500">Revenue ({days}d)</span><b>{inr(data.range.revenue)}</b></div>
              <div><span className="block text-gray-500">Order value ({days}d)</span><b>{inr(data.range.bookedValue)}</b></div>
              <div><span className="block text-gray-500">Avg. order</span><b>{inr(data.range.averageOrderValue)}</b></div>
            </div>
          )}
        </Card>
        <Card title="Orders by status">{isLoading || !data ? <Skeleton className="h-64" /> : <StatusBars counts={s} />}</Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Recent orders" className="lg:col-span-2" actions={<Link href="/orders" className="text-xs font-semibold text-emerald-700 hover:underline">All orders</Link>}>
          {isLoading || !data ? (
            <Skeleton className="h-48" />
          ) : data.recentOrders.length === 0 ? (
            <EmptyState title="No orders yet" />
          ) : (
            <div className="-m-4 overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50"><tr><Th>Order</Th><Th>Customer</Th><Th>Status</Th><Th>Payment</Th><Th className="text-right">Total</Th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {data.recentOrders.map((o: any) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/orders/${o.id}`)}>
                      <Td><span className="font-semibold text-gray-900">{shortId(o.id)}</span><span className="block text-[11px] text-gray-500">{dateTime(o.createdAt)}</span></Td>
                      <Td>{o.user?.name}<span className="block text-[11px] text-gray-500">{o.user?.email}</span></Td>
                      <Td><OrderStatusBadge status={o.status} /></Td>
                      <Td><PaymentBadge status={o.payment?.status} provider={o.payment?.provider} /></Td>
                      <Td className="text-right font-semibold">{inr(o.totalAmount)}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="New customers" actions={<Link href="/users" className="text-xs font-semibold text-emerald-700 hover:underline">All customers</Link>}>
          {isLoading || !data ? (
            <Skeleton className="h-48" />
          ) : data.recentCustomers.length === 0 ? (
            <EmptyState title="No customers yet" />
          ) : (
            <ul className="divide-y divide-gray-100">
              {data.recentCustomers.map((c: any) => (
                <li key={c.id}>
                  <Link href={`/users?customer=${c.id}`} className="flex items-center justify-between gap-2 py-2 hover:text-emerald-700">
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-semibold">{c.name}</span>
                      <span className="block truncate text-[11px] text-gray-500">{c.email}</span>
                    </span>
                    <span className="shrink-0 text-right text-[11px] text-gray-500">{c._count.orders} orders<br />{new Date(c.createdAt).toLocaleDateString('en-IN')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card id="best-sellers" title={`Best-selling products (${days}d)`}>
          {isLoading || !data ? (
            <Skeleton className="h-40" />
          ) : data.bestSellers.length === 0 ? (
            <EmptyState title="No sales in this period" />
          ) : (
            <ol className="space-y-2">
              {data.bestSellers.map((p: any, i: number) => {
                const max = data.bestSellers[0].units || 1;
                return (
                  <li key={p.productId}>
                    <div className="flex justify-between text-xs"><span className="truncate"><b className="mr-1 text-gray-400">{i + 1}.</b>{p.name}</span><span className="shrink-0 font-semibold">{p.units} sold · {inr(p.sales, 0)}</span></div>
                    <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${(p.units / max) * 100}%` }} /></div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
        <Card id="low-stock" title={`Low stock (≤ ${data?.lowStockThreshold ?? 10})`} actions={<Link href="/inventory" className="text-xs font-semibold text-emerald-700 hover:underline">Manage inventory</Link>}>
          {isLoading || !data ? (
            <Skeleton className="h-40" />
          ) : data.lowStock.length === 0 ? (
            <EmptyState title="All products are well stocked" />
          ) : (
            <ul className="divide-y divide-gray-100">
              {data.lowStock.map((i: any) => (
                <li key={i.sku} className="flex items-center justify-between py-2 text-xs">
                  <span className="min-w-0"><span className="block truncate font-semibold">{i.name}</span><span className="text-[11px] text-gray-500">{i.variant} · {i.sku}{!i.isActive && ' · hidden'}</span></span>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${i.stock === 0 ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>{i.stock === 0 ? 'Out of stock' : `${i.stock} left`}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
