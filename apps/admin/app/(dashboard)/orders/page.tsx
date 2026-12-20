'use client';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '@/services/admin.api';
import { useDebounce } from '@/hooks/useDebounce';
import { EmptyState, ErrorState, OrderStatusBadge, Pagination, PaymentBadge, SearchInput, TableSkeleton, Td, Th, Pill, inputCls } from '@/components/admin-ui';
import { apiError, dateTime, inr, ORDER_STATUSES, ORDER_STATUS_LABEL, shortId } from '@/lib/format';

function OrdersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [assignment, setAssignment] = useState(params.get('assignment') ?? '');
  const [paymentStatus, setPaymentStatus] = useState(params.get('paymentStatus') ?? '');
  const [page, setPage] = useState(1);
  const search = useDebounce(q, 350);

  // Keep the URL in sync so filters are shareable / back-button friendly.
  useEffect(() => {
    const u = new URLSearchParams();
    if (search) u.set('q', search);
    if (status) u.set('status', status);
    if (assignment) u.set('assignment', assignment);
    if (paymentStatus) u.set('paymentStatus', paymentStatus);
    router.replace(`/orders${u.toString() ? `?${u}` : ''}`, { scroll: false });
    setPage(1);
  }, [search, status, assignment, paymentStatus, router]);

  const { data: summary } = useQuery({ queryKey: ['orders-summary'], queryFn: adminApi.orderSummary, refetchInterval: 30_000 });
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['orders', { search, status, assignment, paymentStatus, page }],
    queryFn: () => adminApi.orders({ q: search, status, assignment, paymentStatus, page, limit: 25 }),
    placeholderData: (prev) => prev,
    refetchInterval: 30_000,
  });

  const chip = (label: string, value: string, count?: number) => (
    <button
      key={value || 'all'}
      onClick={() => { setStatus(value); setAssignment(''); }}
      aria-pressed={status === value && !assignment}
      className={`rounded-full border px-3 py-1 text-xs font-semibold ${status === value && !assignment ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}
    >
      {label}{count !== undefined && <span className="ml-1 opacity-70">{count}</span>}
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {chip('All', '', summary?.total)}
        {ORDER_STATUSES.map((s) => chip(ORDER_STATUS_LABEL[s], s, summary?.counts?.[s]))}
        <button
          onClick={() => { setAssignment('awaiting'); setStatus(''); }}
          aria-pressed={assignment === 'awaiting'}
          className={`rounded-full border px-3 py-1 text-xs font-semibold ${assignment === 'awaiting' ? 'border-amber-500 bg-amber-500 text-white' : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'}`}
        >
          Awaiting partner <span className="ml-1 opacity-70">{summary?.awaitingAssignment ?? ''}</span>
        </button>
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 sm:flex-row sm:items-center">
        <SearchInput value={q} onChange={setQ} placeholder="Search order id, customer name, email or phone" />
        <select aria-label="Delivery assignment" value={assignment} onChange={(e) => setAssignment(e.target.value)} className={`${inputCls} sm:w-44`}>
          <option value="">Any assignment</option>
          <option value="assigned">Partner assigned</option>
          <option value="unassigned">No partner</option>
          <option value="awaiting">Awaiting partner (ready)</option>
        </select>
        <select aria-label="Payment status" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)} className={`${inputCls} sm:w-40`}>
          <option value="">Any payment</option>
          <option value="PENDING">Payment pending</option>
          <option value="SUCCESS">Paid</option>
          <option value="FAILED">Failed</option>
          <option value="REFUNDED">Refunded</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xs">
        {error ? (
          <div className="p-4"><ErrorState message={apiError(error)} onRetry={() => refetch()} /></div>
        ) : isLoading || !data ? (
          <TableSkeleton cols={7} />
        ) : data.orders.length === 0 ? (
          <EmptyState title="No orders match these filters" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr><Th>Order</Th><Th>Customer</Th><Th>Items</Th><Th>Status</Th><Th>Payment</Th><Th>Delivery partner</Th><Th className="text-right">Total</Th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {data.orders.map((o: any) => (
                    <tr key={o.id} className="cursor-pointer hover:bg-gray-50" onClick={() => router.push(`/orders/${o.id}`)}>
                      <Td>
                        <span className="font-semibold text-gray-900">{shortId(o.id)}</span>
                        {o.type === 'KIT' && <Pill tone="sky">Kit</Pill>}
                        <span className="block text-[11px] text-gray-500">{dateTime(o.createdAt)}</span>
                      </Td>
                      <Td>{o.user?.name}<span className="block text-[11px] text-gray-500">{o.Address?.phone ?? o.user?.email}</span></Td>
                      <Td>{o._count?.items ?? '—'}</Td>
                      <Td><OrderStatusBadge status={o.status} /></Td>
                      <Td><PaymentBadge status={o.payment?.status} provider={o.payment?.provider} /></Td>
                      <Td>
                        {o.delivery?.deliveryBoy?.name ?? (
                          o.status === 'READY_FOR_DISPATCH' ? <Pill tone="amber">Awaiting partner</Pill> : <span className="text-gray-400">—</span>
                        )}
                      </Td>
                      <Td className="text-right font-semibold">
                        {inr(o.totalAmount)}
                        {Number(o.discountAmount) > 0 && <span className="block text-[11px] font-normal text-emerald-700">−{inr(o.discountAmount)} {o.couponCode}</span>}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} total={data.total} limit={25} onPage={setPage} />
          </>
        )}
      </div>
    </div>
  );
}

export default function OrdersIndex() {
  return (
    <Suspense fallback={<TableSkeleton />}>
      <OrdersPage />
    </Suspense>
  );
}
