'use client';
import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Users2, UserCheck, UserX, ShieldAlert, Mail, Phone, MapPin } from 'lucide-react';
import { adminApi } from '@/services/admin.api';
import { useDebounce } from '@/hooks/useDebounce';
import {
  Button, ConfirmDialog, EmptyState, ErrorState, Modal, OrderStatusBadge, Pagination, PaymentBadge, Pill, SearchInput, Skeleton, StatCard, TableSkeleton, Td, Th, inputCls,
} from '@/components/admin-ui';
import { apiError, dateOnly, dateTime, inr, shortId } from '@/lib/format';

function CustomerProfile({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const { data: c, isLoading, error } = useQuery({ queryKey: ['customer', id], queryFn: () => adminApi.customer(id) });
  const toggle = useMutation({
    mutationFn: () => adminApi.setCustomerActive(id, !c.isActive),
    onSuccess: (u: any) => {
      toast.success(u.isActive ? 'Account enabled.' : 'Account disabled and signed out everywhere.');
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ['customer', id] });
      qc.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (e) => toast.error(apiError(e)),
  });
  return (
    <Modal open wide onClose={onClose} title={c?.name ?? 'Customer'}
      footer={c && <Button variant={c.isActive ? 'danger' : 'primary'} onClick={() => setConfirm(true)}>{c.isActive ? 'Disable account' : 'Enable account'}</Button>}>
      {error ? <ErrorState message={apiError(error)} /> : isLoading || !c ? <Skeleton className="h-64" /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Pill tone={c.isActive ? 'emerald' : 'rose'}>{c.isActive ? 'Active' : 'Disabled'}</Pill>
            <Pill tone={c.isVerified ? 'sky' : 'amber'}>{c.isVerified ? 'Email verified' : 'Email not verified'}</Pill>
            <Pill>Joined {dateOnly(c.createdAt)}</Pill>
            <Pill>{c.activeSessions} active session(s)</Pill>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Orders" value={c.stats.orders} />
            <StatCard label="Non-cancelled" value={c.stats.completedOrders} />
            <StatCard label="Total spent" value={inr(c.stats.totalSpent, 0)} tone="emerald" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1 text-xs">
              <p className="font-semibold text-gray-700">Contact</p>
              <a className="flex items-center gap-1 text-emerald-700" href={`mailto:${c.email}`}><Mail className="h-3 w-3" />{c.email}</a>
              {c.phone ? <a className="flex items-center gap-1 text-emerald-700" href={`tel:${c.phone}`}><Phone className="h-3 w-3" />{c.phone}</a> : <p className="text-gray-400">No phone on profile</p>}
            </div>
            <div className="space-y-2 text-xs">
              <p className="font-semibold text-gray-700">Addresses</p>
              {c.addresses.length === 0 ? <p className="text-gray-400">No saved addresses</p> : c.addresses.map((a: any) => (
                <p key={a.id} className="flex gap-1"><MapPin className="mt-0.5 h-3 w-3 shrink-0" /><span>{a.fullName}, {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.postalCode} · {a.phone}{a.isDefault && ' (default)'}</span></p>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-gray-700">Order history</p>
            {c.orders.length === 0 ? <EmptyState title="No orders yet" /> : (
              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full">
                  <thead className="bg-gray-50"><tr><Th>Order</Th><Th>Date</Th><Th>Status</Th><Th>Payment</Th><Th className="text-right">Total</Th></tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {c.orders.map((o: any) => (
                      <tr key={o.id}>
                        <Td><Link href={`/orders/${o.id}`} className="font-semibold text-emerald-700 hover:underline">{shortId(o.id)}</Link></Td>
                        <Td>{dateTime(o.createdAt)}</Td>
                        <Td><OrderStatusBadge status={o.status} /></Td>
                        <Td><PaymentBadge status={o.payment?.status} provider={o.payment?.provider} /></Td>
                        <Td className="text-right">{inr(o.totalAmount)}{o.couponCode && <span className="block text-[11px] text-emerald-700">{o.couponCode}</span>}</Td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        danger={c?.isActive}
        title={c?.isActive ? 'Disable this account?' : 'Enable this account?'}
        message={c?.isActive ? 'The customer is signed out on all devices and cannot log in until you enable the account again. Their orders are not affected.' : 'The customer will be able to log in again.'}
        confirmLabel={c?.isActive ? 'Disable' : 'Enable'}
        loading={toggle.isPending}
        onConfirm={() => toggle.mutate()}
        onClose={() => setConfirm(false)}
      />
    </Modal>
  );
}

function CustomersPage() {
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebounce(q, 300);
  const selected = params.get('customer');

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['customers', search, status, page],
    queryFn: () => adminApi.customers({ q: search, status, page, limit: 25 }),
    placeholderData: (prev) => prev,
  });

  const open = (id: string | null) => router.replace(id ? `/users?customer=${id}` : '/users', { scroll: false });
  const s = data?.summary;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Customers" value={s?.total ?? '…'} icon={Users2} onClick={() => setStatus('')} />
        <StatCard label="Active" value={s?.active ?? '…'} icon={UserCheck} tone="emerald" onClick={() => setStatus('active')} />
        <StatCard label="Disabled" value={s?.disabled ?? '…'} icon={UserX} tone="rose" onClick={() => setStatus('disabled')} />
        <StatCard label="Unverified email" value={s?.unverified ?? '…'} icon={ShieldAlert} tone="amber" onClick={() => setStatus('unverified')} />
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 sm:flex-row">
        <SearchInput value={q} onChange={(v) => { setQ(v); setPage(1); }} placeholder="Search name, email or phone" />
        <select aria-label="Account status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={`${inputCls} sm:w-44`}>
          <option value="">All accounts</option><option value="active">Active</option><option value="disabled">Disabled</option><option value="unverified">Email not verified</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xs">
        {error ? <div className="p-4"><ErrorState message={apiError(error)} onRetry={() => refetch()} /></div>
          : isLoading || !data ? <TableSkeleton cols={6} />
          : data.customers.length === 0 ? <EmptyState title="No customers found" />
          : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50"><tr><Th>Customer</Th><Th>Contact</Th><Th>Orders</Th><Th>Total spent</Th><Th>Last order</Th><Th>Status</Th></tr></thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.customers.map((c: any) => (
                      <tr key={c.id} className="cursor-pointer hover:bg-gray-50" onClick={() => open(c.id)}>
                        <Td><span className="font-semibold text-gray-900">{c.name}</span><span className="block text-[11px] text-gray-500">Joined {dateOnly(c.createdAt)}</span></Td>
                        <Td>{c.email}<span className="block text-[11px] text-gray-500">{c.phone ?? '—'}</span></Td>
                        <Td>{c.ordersCount}</Td>
                        <Td>{inr(c.totalSpent, 0)}</Td>
                        <Td>{c.lastOrderAt ? dateOnly(c.lastOrderAt) : '—'}</Td>
                        <Td>
                          <div className="flex flex-wrap gap-1">
                            <Pill tone={c.isActive ? 'emerald' : 'rose'}>{c.isActive ? 'Active' : 'Disabled'}</Pill>
                            {!c.isVerified && <Pill tone="amber">Unverified</Pill>}
                          </div>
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
      {selected && <CustomerProfile id={selected} onClose={() => open(null)} />}
    </div>
  );
}

export default function UsersPage() {
  return <Suspense fallback={<TableSkeleton />}><CustomersPage /></Suspense>;
}
