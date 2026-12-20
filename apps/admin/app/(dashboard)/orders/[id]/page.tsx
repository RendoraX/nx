'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, MapPin, Phone, Mail, Truck, CreditCard, User, Package, History, RotateCcw } from 'lucide-react';
import { adminApi } from '@/services/admin.api';
import { Button, Card, ConfirmDialog, ErrorState, OrderStatusBadge, PaymentBadge, Pill, Skeleton, inputCls, labelCls } from '@/components/admin-ui';
import { apiError, dateTime, inr, ORDER_NEXT, ORDER_STATUS_LABEL, shortId } from '@/lib/format';

const ACTION_LABEL: Record<string, string> = {
  CONFIRMED: 'Confirm order',
  PACKED: 'Start processing',
  READY_FOR_DISPATCH: 'Mark ready for dispatch',
  SHIPPED: 'Mark picked up (override)',
  OUT_FOR_DELIVERY: 'Mark out for delivery (override)',
  DELIVERED: 'Mark delivered (override)',
};

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const qc = useQueryClient();
  const { data: order, isLoading, error, refetch } = useQuery({ queryKey: ['order', id], queryFn: () => adminApi.order(id), refetchInterval: 20_000 });
  const { data: partners } = useQuery({ queryKey: ['partners', 'active'], queryFn: () => adminApi.partners({ status: 'active' }) });

  const [pending, setPending] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [partnerId, setPartnerId] = useState('');

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['order', id] });
    qc.invalidateQueries({ queryKey: ['orders'] });
    qc.invalidateQueries({ queryKey: ['orders-summary'] });
    qc.invalidateQueries({ queryKey: ['overview'] });
    qc.invalidateQueries({ queryKey: ['partners'] });
  };

  const statusMut = useMutation({
    mutationFn: (status: string) => adminApi.setOrderStatus(id, status),
    onSuccess: (o: any) => {
      const a = o?.assignment;
      toast.success(`Order is now “${ORDER_STATUS_LABEL[o.status] ?? o.status}”.`);
      if (o?.status === 'READY_FOR_DISPATCH') {
        if (a?.assigned) toast.success('A delivery partner was assigned automatically.');
        else toast.warning('No delivery partner is available right now. Assign one manually below.');
      }
      setPending(null);
      refresh();
    },
    onError: (e) => { toast.error(apiError(e)); setPending(null); },
  });
  const cancelMut = useMutation({
    mutationFn: () => adminApi.cancelOrder(id, reason || undefined),
    onSuccess: (o: any) => {
      toast.success('Order cancelled. Stock and coupon use were returned.');
      if (o?.needsRefund) toast.warning('This order was paid online. Issue the refund from this page.');
      setCancelOpen(false);
      refresh();
    },
    onError: (e) => toast.error(apiError(e)),
  });
  const refundMut = useMutation({
    mutationFn: () => adminApi.refundOrder(id),
    onSuccess: () => { toast.success('Refund issued.'); setRefundOpen(false); refresh(); },
    onError: (e) => toast.error(apiError(e)),
  });
  const assignMut = useMutation({
    mutationFn: (pid: string) => adminApi.assignOrder(id, pid),
    onSuccess: () => { toast.success('Delivery partner assigned.'); setPartnerId(''); refresh(); },
    onError: (e) => toast.error(apiError(e)),
  });

  if (error) return <ErrorState message={apiError(error, 'Could not load this order.')} onRetry={() => refetch()} />;
  if (isLoading || !order) return <div className="space-y-4"><Skeleton className="h-16" /><div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-64 lg:col-span-2" /><Skeleton className="h-64" /></div></div>;

  // Moving back from "ready for dispatch" to "processing" is a correction, shown separately.
  const next = (ORDER_NEXT[order.status] ?? []).filter((s) => s !== 'CANCELLED' && !(order.status === 'READY_FOR_DISPATCH' && s === 'PACKED'));
  const canMoveBack = order.status === 'READY_FOR_DISPATCH' && !order.delivery?.pickedAt;
  const canCancel = (ORDER_NEXT[order.status] ?? []).includes('CANCELLED');
  const canAssign = ['CONFIRMED', 'PACKED', 'READY_FOR_DISPATCH'].includes(order.status);
  const paidOnline = order.payment?.provider === 'RAZORPAY' && order.payment?.status === 'SUCCESS';
  const blockedConfirm = order.status === 'PENDING' && order.payment?.provider === 'RAZORPAY' && order.payment?.status !== 'SUCCESS';
  const a = order.address ?? order.Address;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link href="/orders" aria-label="Back to orders" className="rounded-lg border border-gray-200 p-2 hover:bg-gray-50"><ArrowLeft className="h-4 w-4" /></Link>
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">Order {shortId(order.id)} <OrderStatusBadge status={order.status} /></h2>
            <p className="text-[11px] text-gray-500">Placed {dateTime(order.createdAt)} · {order.type === 'KIT' ? `Custom kit: ${order.kitName}` : 'Products'}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {next.map((s) => (
            <Button
              key={s}
              variant={ACTION_LABEL[s]?.includes('override') ? 'secondary' : 'primary'}
              disabled={(s === 'CONFIRMED' && blockedConfirm) || statusMut.isPending}
              title={s === 'CONFIRMED' && blockedConfirm ? 'Online orders are confirmed automatically once paid' : undefined}
              onClick={() => setPending(s)}
            >
              {ACTION_LABEL[s] ?? ORDER_STATUS_LABEL[s]}
            </Button>
          ))}
          {canMoveBack && <Button variant="secondary" onClick={() => setPending('PACKED')}>Back to processing</Button>}
          {canCancel && <Button variant="danger" onClick={() => setCancelOpen(true)}>Cancel order</Button>}
          {order.status === 'CANCELLED' && paidOnline && <Button variant="secondary" onClick={() => setRefundOpen(true)}><RotateCcw className="h-3.5 w-3.5" /> Refund payment</Button>}
        </div>
      </div>
      {blockedConfirm && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Waiting for online payment. The order confirms itself when Razorpay reports the payment.</p>}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title={<span className="flex items-center gap-1.5"><Package className="h-3.5 w-3.5" /> Items</span>}>
            <div className="-m-4 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-[10px] uppercase tracking-wider text-gray-500"><tr><th className="px-4 py-2 text-left">Product</th><th className="px-4 py-2 text-left">SKU</th><th className="px-4 py-2 text-right">Qty</th><th className="px-4 py-2 text-right">Price</th><th className="px-4 py-2 text-right">Total</th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {order.items?.map((it: any) => (
                    <tr key={it.id}>
                      <td className="px-4 py-2.5"><span className="font-semibold">{it.variant?.product?.name}</span><span className="block text-[11px] text-gray-500">{it.variant?.size}</span></td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-gray-500">{it.variant?.sku}</td>
                      <td className="px-4 py-2.5 text-right">{it.quantity}</td>
                      <td className="px-4 py-2.5 text-right">{inr(it.price)}</td>
                      <td className="px-4 py-2.5 text-right font-semibold">{inr(Number(it.price) * it.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <dl className="mt-6 ml-auto max-w-xs space-y-1 text-xs">
              <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd>{inr(order.subtotal)}</dd></div>
              {Number(order.discountAmount) > 0 && <div className="flex justify-between text-emerald-700"><dt>Discount {order.couponCode && <Pill tone="emerald">{order.couponCode}</Pill>}</dt><dd>−{inr(order.discountAmount)}</dd></div>}
              <div className="flex justify-between"><dt className="text-gray-500">Delivery</dt><dd>{Number(order.shippingAmount) === 0 ? 'Free' : inr(order.shippingAmount)}</dd></div>
              <div className="flex justify-between border-t border-gray-100 pt-1 text-sm font-bold"><dt>Total</dt><dd>{inr(order.totalAmount)}</dd></div>
            </dl>
          </Card>

          <Card title={<span className="flex items-center gap-1.5"><History className="h-3.5 w-3.5" /> Timeline</span>}>
            <ol className="space-y-3 border-l border-gray-200 pl-4">
              {order.statusHistory?.map((h: any) => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                  <div className="flex flex-wrap items-center gap-2 text-xs"><OrderStatusBadge status={h.status} /><span className="text-gray-500">{dateTime(h.createdAt)}</span></div>
                  {h.note && <p className="mt-0.5 text-xs text-gray-600">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title={<span className="flex items-center gap-1.5"><Truck className="h-3.5 w-3.5" /> Delivery</span>}>
            {order.delivery ? (
              <div className="space-y-1 text-xs">
                <p className="text-sm font-semibold text-gray-900">{order.delivery.deliveryBoy?.name}</p>
                {order.delivery.deliveryBoy?.phone && <a className="flex items-center gap-1 text-emerald-700" href={`tel:${order.delivery.deliveryBoy.phone}`}><Phone className="h-3 w-3" />{order.delivery.deliveryBoy.phone}</a>}
                <p className="text-gray-500">Assigned {dateTime(order.delivery.assignedAt)} {order.delivery.autoAssigned ? '(automatic)' : '(by admin)'}</p>
                <p className="text-gray-500">Accepted: {order.delivery.acceptedAt ? dateTime(order.delivery.acceptedAt) : 'not yet'}</p>
                {order.delivery.pickedAt && <p className="text-gray-500">Picked up {dateTime(order.delivery.pickedAt)}</p>}
                {order.delivery.deliveredAt && <p className="text-gray-500">Delivered {dateTime(order.delivery.deliveredAt)}</p>}
              </div>
            ) : (
              <p className="text-xs text-gray-500">
                {order.status === 'READY_FOR_DISPATCH' ? <Pill tone="amber">Awaiting partner</Pill> : 'No partner yet.'}{' '}
                {['CONFIRMED', 'PACKED'].includes(order.status) && 'A partner is assigned automatically when you mark the order ready for dispatch.'}
              </p>
            )}
            {canAssign && (
              <div className="mt-4 space-y-2 border-t border-gray-100 pt-3">
                <label htmlFor="partner" className={labelCls}>{order.delivery ? 'Reassign to' : 'Assign manually'}</label>
                <select id="partner" value={partnerId} onChange={(e) => setPartnerId(e.target.value)} className={inputCls}>
                  <option value="">Choose a delivery partner…</option>
                  {partners?.filter((p) => p.id !== order.delivery?.deliveryBoyId).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.isAvailable ? 'on duty' : 'off duty'}, {p.counts.active} active
                    </option>
                  ))}
                </select>
                <Button className="w-full" disabled={!partnerId} loading={assignMut.isPending} onClick={() => assignMut.mutate(partnerId)}>
                  {order.delivery ? 'Reassign' : 'Assign'}
                </Button>
                {partners && partners.length === 0 && <p className="text-[11px] text-gray-500">No active delivery partners. Add one under Delivery Partners.</p>}
              </div>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" /> Customer</span>}>
            <div className="space-y-1 text-xs">
              <Link href={`/users?customer=${order.user?.id}`} className="text-sm font-semibold text-gray-900 hover:text-emerald-700">{order.user?.name}</Link>
              <p className="flex items-center gap-1 text-gray-600"><Mail className="h-3 w-3" /> {order.user?.email}</p>
              {(a?.phone || order.user?.phone) && <a href={`tel:${a?.phone ?? order.user?.phone}`} className="flex items-center gap-1 text-emerald-700"><Phone className="h-3 w-3" /> {a?.phone ?? order.user?.phone}</a>}
            </div>
            {a && (
              <div className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-700">
                <p className="mb-1 flex items-center gap-1 font-semibold"><MapPin className="h-3 w-3" /> Delivery address</p>
                <p>{a.fullName}</p><p>{a.line1}</p>{a.line2 && <p>{a.line2}</p>}<p>PIN {a.postalCode}</p>
              </div>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" /> Payment</span>}>
            <div className="space-y-1 text-xs">
              <PaymentBadge status={order.payment?.status} provider={order.payment?.provider} />
              <p className="text-gray-600">Amount: <b>{inr(order.payment?.amount)}</b></p>
              <p className="text-gray-600">Method: {order.payment?.provider === 'COD' ? 'Cash on delivery' : 'Online (Razorpay)'}</p>
              {order.payment?.transactionId && <p className="break-all font-mono text-[11px] text-gray-500">{order.payment.transactionId}</p>}
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={!!pending}
        title="Change order status"
        message={<>Move order {shortId(order.id)} from <b>{ORDER_STATUS_LABEL[order.status]}</b> to <b>{pending ? ORDER_STATUS_LABEL[pending] : ''}</b>?{pending === 'READY_FOR_DISPATCH' && !order.delivery && ' The least-busy available delivery partner will be assigned automatically.'}</>}
        confirmLabel="Update status"
        loading={statusMut.isPending}
        onConfirm={() => pending && statusMut.mutate(pending)}
        onClose={() => setPending(null)}
      />
      <ConfirmDialog
        open={cancelOpen}
        danger
        title="Cancel this order?"
        message="Reserved stock and any coupon use are returned. The customer and delivery partner will see the order as cancelled."
        confirmLabel="Cancel order"
        loading={cancelMut.isPending}
        onConfirm={() => cancelMut.mutate()}
        onClose={() => setCancelOpen(false)}
      >
        <label className={labelCls} htmlFor="reason">Reason (optional, shown in the timeline)</label>
        <input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} className={inputCls} />
      </ConfirmDialog>
      <ConfirmDialog
        open={refundOpen}
        title="Refund payment"
        message={<>Refund {inr(order.payment?.amount)} to the customer through Razorpay?</>}
        confirmLabel="Issue refund"
        loading={refundMut.isPending}
        onConfirm={() => refundMut.mutate()}
        onClose={() => setRefundOpen(false)}
      />
    </div>
  );
}
