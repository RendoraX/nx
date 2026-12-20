'use client';
import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UserPlus, Truck, CircleDot, CheckCircle2, Clock, Phone } from 'lucide-react';
import { adminApi } from '@/services/admin.api';
import { useDebounce } from '@/hooks/useDebounce';
import {
  Button, ConfirmDialog, EmptyState, ErrorState, Modal, OrderStatusBadge, Pill, SearchInput, Skeleton, StatCard, TableSkeleton, Td, Th, inputCls, labelCls,
} from '@/components/admin-ui';
import { apiError, dateTime, inr, shortId } from '@/lib/format';

function PartnerDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: p, isLoading, error } = useQuery({ queryKey: ['partner', id], queryFn: () => adminApi.partner(id), refetchInterval: 20_000 });
  const [tab, setTab] = useState<'active' | 'completed' | 'cancelled' | 'all'>('active');
  const rows = (p?.assignments ?? []).filter((a: any) =>
    tab === 'all' ? true : tab === 'completed' ? a.order.status === 'DELIVERED' : tab === 'cancelled' ? a.order.status === 'CANCELLED' : !['DELIVERED', 'CANCELLED'].includes(a.order.status),
  );
  return (
    <Modal open wide onClose={onClose} title={p ? p.name : 'Delivery partner'}>
      {error ? <ErrorState message={apiError(error)} /> : isLoading || !p ? <Skeleton className="h-64" /> : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Pill tone={p.isActive ? 'emerald' : 'rose'}>{p.isActive ? 'Active' : 'Deactivated'}</Pill>
            <Pill tone={p.isAvailable ? 'sky' : 'gray'}>{p.isAvailable ? 'On duty' : 'Off duty'}</Pill>
            <span className="text-gray-600">{p.email}</span>
            {p.phone && <a href={`tel:${p.phone}`} className="flex items-center gap-1 text-emerald-700"><Phone className="h-3 w-3" />{p.phone}</a>}
            <span className="text-gray-500">Partner since {new Date(p.createdAt).toLocaleDateString('en-IN')}</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <StatCard label="New requests" value={p.counts.requests} />
            <StatCard label="Active" value={p.counts.active} />
            <StatCard label="Delivered" value={p.counts.completed} tone="emerald" />
            <StatCard label="Cancelled" value={p.counts.cancelled} tone="rose" />
          </div>
          <div className="flex gap-1" role="tablist">
            {(['active', 'completed', 'cancelled', 'all'] as const).map((t) => (
              <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === t ? 'bg-emerald-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}>
                {t === 'all' ? 'History' : t.charAt(0).toUpperCase() + t.slice(1)}
              </button>
            ))}
          </div>
          {rows.length === 0 ? <EmptyState title="Nothing here" /> : (
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="w-full">
                <thead className="bg-gray-50"><tr><Th>Order</Th><Th>Customer</Th><Th>Status</Th><Th>Assigned</Th><Th>Delivered</Th><Th className="text-right">Amount</Th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {rows.map((a: any) => (
                    <tr key={a.id}>
                      <Td><Link href={`/orders/${a.order.id}`} className="font-semibold text-emerald-700 hover:underline">{shortId(a.order.id)}</Link>{!a.acceptedAt && !['DELIVERED', 'CANCELLED'].includes(a.order.status) && <span className="ml-1"><Pill tone="amber">Not accepted</Pill></span>}</Td>
                      <Td>{a.order.Address?.fullName}<span className="block text-[11px] text-gray-500">{a.order.Address?.postalCode}</span></Td>
                      <Td><OrderStatusBadge status={a.order.status} /></Td>
                      <Td>{dateTime(a.assignedAt)}{a.autoAssigned && <span className="block text-[11px] text-gray-500">automatic</span>}</Td>
                      <Td>{dateTime(a.deliveredAt)}</Td>
                      <Td className="text-right">{inr(a.order.totalAmount)}<span className="block text-[11px] text-gray-500">{a.order.payment?.provider}</span></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export default function DeliveryPartnersPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const search = useDebounce(q, 300);
  const [addOpen, setAddOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [detail, setDetail] = useState<string | null>(null);
  const [toggleTarget, setToggleTarget] = useState<any>(null);

  const { data: partners, isLoading, error, refetch } = useQuery({ queryKey: ['partners', search, status], queryFn: () => adminApi.partners({ q: search, status }), refetchInterval: 30_000 });
  const { data: summary } = useQuery({ queryKey: ['orders-summary'], queryFn: adminApi.orderSummary, refetchInterval: 30_000 });

  const invalidate = () => { qc.invalidateQueries({ queryKey: ['partners'] }); qc.invalidateQueries({ queryKey: ['partner'] }); qc.invalidateQueries({ queryKey: ['overview'] }); };
  const add = useMutation({
    mutationFn: () => adminApi.addPartner(email),
    onSuccess: (p: any) => { toast.success(`${p.name} is now a delivery partner. They sign in to the delivery app with their existing password.`); setAddOpen(false); setEmail(''); invalidate(); },
    onError: (e) => toast.error(apiError(e)),
  });
  const toggle = useMutation({
    mutationFn: (p: any) => adminApi.setPartnerActive(p.id, !p.isActive),
    onSuccess: (p: any) => {
      toast.success(p.isActive ? `${p.name} activated.` : `${p.name} deactivated${p.releasedOrders ? `; ${p.releasedOrders} order(s) reassigned` : ''}.`);
      setToggleTarget(null);
      invalidate();
    },
    onError: (e) => toast.error(apiError(e)),
  });

  const all = partners ?? [];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Partners" value={isLoading ? '…' : all.length} icon={Truck} />
        <StatCard label="On duty now" value={isLoading ? '…' : all.filter((p) => p.isActive && p.isAvailable).length} icon={CircleDot} tone="emerald" />
        <StatCard label="Deliveries in progress" value={isLoading ? '…' : all.reduce((n, p) => n + p.counts.active, 0)} icon={Clock} tone="sky" />
        <StatCard label="Awaiting a partner" value={summary?.awaitingAssignment ?? '…'} icon={CheckCircle2} tone={summary?.awaitingAssignment ? 'amber' : 'gray'} onClick={() => (window.location.href = '/orders?assignment=awaiting')} />
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder="Search name, email or phone" />
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} sm:w-40`}>
            <option value="">All partners</option><option value="available">On duty</option><option value="active">Active</option><option value="inactive">Deactivated</option>
          </select>
        </div>
        <Button onClick={() => setAddOpen(true)}><UserPlus className="h-3.5 w-3.5" /> Add partner</Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xs">
        {error ? <div className="p-4"><ErrorState message={apiError(error)} onRetry={() => refetch()} /></div>
          : isLoading ? <TableSkeleton cols={6} />
          : all.length === 0 ? <EmptyState title="No delivery partners" message="Add an existing registered account as a delivery partner." action={<Button onClick={() => setAddOpen(true)}>Add partner</Button>} />
          : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50"><tr><Th>Partner</Th><Th>Availability</Th><Th>New requests</Th><Th>In progress</Th><Th>Delivered</Th><Th>Account</Th><Th className="text-right">Actions</Th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {all.map((p) => (
                    <tr key={p.id} className="hover:bg-gray-50">
                      <Td><button onClick={() => setDetail(p.id)} className="text-left"><span className="font-semibold text-gray-900 hover:text-emerald-700">{p.name}</span><span className="block text-[11px] text-gray-500">{p.phone ?? p.email}</span></button></Td>
                      <Td>{p.isActive ? <Pill tone={p.isAvailable ? 'emerald' : 'gray'}>{p.isAvailable ? 'On duty' : 'Off duty'}</Pill> : <span className="text-gray-400">—</span>}</Td>
                      <Td>{p.counts.requests}</Td>
                      <Td>{p.counts.active}</Td>
                      <Td>{p.counts.completed}</Td>
                      <Td><Pill tone={p.isActive ? 'emerald' : 'rose'}>{p.isActive ? 'Active' : 'Deactivated'}</Pill></Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" onClick={() => setDetail(p.id)}>View</Button>
                          <Button variant={p.isActive ? 'secondary' : 'primary'} onClick={() => setToggleTarget(p)}>{p.isActive ? 'Deactivate' : 'Activate'}</Button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add delivery partner"
        footer={<><Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button><Button loading={add.isPending} disabled={!email.includes('@')} onClick={() => add.mutate()}>Make delivery partner</Button></>}>
        <p className="mb-3 text-gray-600">The person must already have a verified account (they register on the shop like any customer). Their account is switched to the delivery role — no duplicate account is created, and they keep their password.</p>
        <label className={labelCls} htmlFor="p-email">Account email</label>
        <input id="p-email" type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="rider@example.com" />
      </Modal>

      <ConfirmDialog
        open={!!toggleTarget}
        danger={toggleTarget?.isActive}
        title={toggleTarget?.isActive ? `Deactivate ${toggleTarget?.name}?` : `Activate ${toggleTarget?.name}?`}
        message={toggleTarget?.isActive
          ? 'They are signed out, can no longer log in, and get no new orders. Orders they have not picked up yet are reassigned to other partners. Parcels already picked up stay with them.'
          : 'They can sign in again and receive orders when they mark themselves on duty.'}
        confirmLabel={toggleTarget?.isActive ? 'Deactivate' : 'Activate'}
        loading={toggle.isPending}
        onConfirm={() => toggle.mutate(toggleTarget)}
        onClose={() => setToggleTarget(null)}
      />

      {detail && <PartnerDetail id={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
