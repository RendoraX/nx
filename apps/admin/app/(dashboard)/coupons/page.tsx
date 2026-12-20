'use client';
import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Power, Ticket } from 'lucide-react';
import { adminApi } from '@/services/admin.api';
import { useDebounce } from '@/hooks/useDebounce';
import {
  Button, ConfirmDialog, CouponBadge, EmptyState, ErrorState, Modal, SearchInput, TableSkeleton, Td, Th, inputCls, labelCls, StatCard,
} from '@/components/admin-ui';
import { apiError, dateOnly, inr } from '@/lib/format';

type Form = {
  id?: string;
  code: string;
  name: string;
  description: string;
  discountType: 'PERCENTAGE' | 'FIXED';
  value: string;
  minOrderAmount: string;
  maxDiscountAmount: string;
  startsAt: string;
  expiresAt: string;
  usageLimit: string;
  perCustomerLimit: string;
  isActive: boolean;
  scope: 'ALL' | 'PRODUCTS' | 'CATEGORIES';
  productIds: string[];
  categoryIds: string[];
};

const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const blank = (): Form => ({
  code: '', name: '', description: '', discountType: 'PERCENTAGE', value: '', minOrderAmount: '', maxDiscountAmount: '',
  startsAt: local(new Date()), expiresAt: local(new Date(Date.now() + 30 * 864e5)), usageLimit: '', perCustomerLimit: '1',
  isActive: true, scope: 'ALL', productIds: [], categoryIds: [],
});

function toForm(c: any): Form {
  return {
    id: c.id, code: c.code, name: c.name, description: c.description ?? '', discountType: c.discountType, value: String(c.value),
    minOrderAmount: c.minOrderAmount != null ? String(c.minOrderAmount) : '', maxDiscountAmount: c.maxDiscountAmount != null ? String(c.maxDiscountAmount) : '',
    startsAt: local(new Date(c.startsAt)), expiresAt: local(new Date(c.expiresAt)), usageLimit: c.usageLimit != null ? String(c.usageLimit) : '',
    perCustomerLimit: c.perCustomerLimit != null ? String(c.perCustomerLimit) : '', isActive: c.isActive, scope: c.scope,
    productIds: c.products.map((p: any) => p.id), categoryIds: c.categories.map((x: any) => x.id),
  };
}

function toBody(f: Form) {
  const n = (v: string) => (v.trim() === '' ? null : Number(v));
  return {
    code: f.code, name: f.name, description: f.description || null, discountType: f.discountType, value: Number(f.value),
    minOrderAmount: n(f.minOrderAmount), maxDiscountAmount: f.discountType === 'PERCENTAGE' ? n(f.maxDiscountAmount) : null,
    startsAt: new Date(f.startsAt).toISOString(), expiresAt: new Date(f.expiresAt).toISOString(),
    usageLimit: n(f.usageLimit), perCustomerLimit: n(f.perCustomerLimit), isActive: f.isActive, scope: f.scope,
    productIds: f.scope === 'PRODUCTS' ? f.productIds : undefined, categoryIds: f.scope === 'CATEGORIES' ? f.categoryIds : undefined,
  };
}

function describe(c: any) {
  const v = c.discountType === 'PERCENTAGE' ? `${c.value}% off` : `${inr(c.value, 0)} off`;
  const parts = [v];
  if (c.maxDiscountAmount) parts.push(`up to ${inr(c.maxDiscountAmount, 0)}`);
  if (c.minOrderAmount) parts.push(`on orders over ${inr(c.minOrderAmount, 0)}`);
  return parts.join(' ');
}

export default function CouponsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const search = useDebounce(q, 300);
  const [form, setForm] = useState<Form | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toDelete, setToDelete] = useState<any>(null);

  const { data: coupons, isLoading, error, refetch } = useQuery({ queryKey: ['coupons', search, status], queryFn: () => adminApi.coupons({ q: search, status }) });
  const { data: all } = useQuery({ queryKey: ['coupons', 'all'], queryFn: () => adminApi.coupons() });
  const { data: products } = useQuery({ queryKey: ['admin-products-lite'], queryFn: () => adminApi.products({ limit: '200' }), enabled: !!form });
  const { data: categories } = useQuery({ queryKey: ['categories'], queryFn: adminApi.categories, enabled: !!form });

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    (all ?? []).forEach((x) => (c[x.status] = (c[x.status] ?? 0) + 1));
    return c;
  }, [all]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ['coupons'] });
  const save = useMutation({
    mutationFn: (f: Form) => (f.id ? adminApi.updateCoupon(f.id, toBody(f)) : adminApi.createCoupon(toBody(f))),
    onSuccess: (_c, f) => { toast.success(f.id ? 'Coupon updated.' : 'Coupon created.'); setForm(null); invalidate(); },
    onError: (e: any) => {
      const issues = e?.response?.data?.issues as Array<{ path: string; message: string }> | undefined;
      if (issues?.length) setErrors(Object.fromEntries(issues.map((i) => [i.path, i.message])));
      toast.error(apiError(e));
    },
  });
  const toggle = useMutation({
    mutationFn: (c: any) => adminApi.setCouponActive(c.id, !c.isActive),
    onSuccess: (c: any) => { toast.success(c.isActive ? 'Coupon activated.' : 'Coupon deactivated.'); invalidate(); },
    onError: (e) => toast.error(apiError(e)),
  });
  const del = useMutation({
    mutationFn: (c: any) => adminApi.deleteCoupon(c.id),
    onSuccess: () => { toast.success('Coupon deleted.'); setToDelete(null); invalidate(); },
    onError: (e) => { toast.error(apiError(e)); setToDelete(null); },
  });

  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const err = (k: string) => errors[k] && <p className="mt-1 text-[11px] text-rose-600">{errors[k]}</p>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {['ACTIVE', 'SCHEDULED', 'EXPIRED', 'EXHAUSTED', 'DISABLED'].map((s) => (
          <StatCard key={s} label={s.toLowerCase()} value={counts[s] ?? 0} onClick={() => setStatus(status === s ? '' : s)} icon={Ticket} tone={s === 'ACTIVE' ? 'emerald' : s === 'DISABLED' ? 'rose' : s === 'SCHEDULED' ? 'sky' : 'gray'} />
        ))}
      </div>

      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder="Search code or name" />
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} sm:w-40`}>
            <option value="">All statuses</option>
            {['ACTIVE', 'SCHEDULED', 'EXPIRED', 'EXHAUSTED', 'DISABLED'].map((s) => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
          </select>
        </div>
        <Button onClick={() => { setErrors({}); setForm(blank()); }}><Plus className="h-3.5 w-3.5" /> New coupon</Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-2xs">
        {error ? <div className="p-4"><ErrorState message={apiError(error)} onRetry={() => refetch()} /></div>
          : isLoading ? <TableSkeleton cols={6} />
          : !coupons?.length ? <EmptyState title="No coupons yet" message="Create a coupon code customers can apply at checkout." action={<Button onClick={() => setForm(blank())}>Create coupon</Button>} />
          : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50"><tr><Th>Code</Th><Th>Discount</Th><Th>Applies to</Th><Th>Valid</Th><Th>Usage</Th><Th>Status</Th><Th className="text-right">Actions</Th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {coupons.map((c) => (
                    <tr key={c.id} className="hover:bg-gray-50">
                      <Td><span className="font-mono text-sm font-bold text-gray-900">{c.code}</span><span className="block text-[11px] text-gray-500">{c.name}</span></Td>
                      <Td>{describe(c)}</Td>
                      <Td>{c.scope === 'ALL' ? 'Entire store' : c.scope === 'PRODUCTS' ? `${c.products.length} product(s)` : c.categories.map((x: any) => x.name).join(', ')}</Td>
                      <Td>{dateOnly(c.startsAt)} – {dateOnly(c.expiresAt)}</Td>
                      <Td>{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ''}{c.perCustomerLimit ? <span className="block text-[11px] text-gray-500">{c.perCustomerLimit} per customer</span> : null}</Td>
                      <Td><CouponBadge status={c.status} /></Td>
                      <Td className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" aria-label={`Edit ${c.code}`} onClick={() => { setErrors({}); setForm(toForm(c)); }}><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button variant="ghost" aria-label={c.isActive ? `Deactivate ${c.code}` : `Activate ${c.code}`} title={c.isActive ? 'Deactivate' : 'Activate'} onClick={() => toggle.mutate(c)}><Power className={`h-3.5 w-3.5 ${c.isActive ? 'text-emerald-600' : 'text-gray-400'}`} /></Button>
                          <Button variant="ghost" aria-label={`Delete ${c.code}`} onClick={() => setToDelete(c)}><Trash2 className="h-3.5 w-3.5 text-rose-600" /></Button>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>

      <Modal
        open={!!form}
        wide
        onClose={() => setForm(null)}
        title={form?.id ? `Edit coupon ${form.code}` : 'New coupon'}
        footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button loading={save.isPending} onClick={() => form && (setErrors({}), save.mutate(form))}>{form?.id ? 'Save changes' : 'Create coupon'}</Button></>}
      >
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className={labelCls} htmlFor="c-code">Coupon code</label><input id="c-code" className={`${inputCls} font-mono uppercase`} value={form.code} onChange={(e) => set({ code: e.target.value.toUpperCase() })} placeholder="DIWALI20" />{err('code')}</div>
            <div><label className={labelCls} htmlFor="c-name">Name</label><input id="c-name" className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Diwali sale" />{err('name')}</div>
            <div className="sm:col-span-2"><label className={labelCls} htmlFor="c-desc">Description (shown to customers)</label><textarea id="c-desc" rows={2} className={inputCls} value={form.description} onChange={(e) => set({ description: e.target.value })} /></div>
            <div>
              <span className={labelCls}>Discount type</span>
              <div className="flex gap-2">
                {(['PERCENTAGE', 'FIXED'] as const).map((t) => (
                  <button key={t} type="button" onClick={() => set({ discountType: t })} aria-pressed={form.discountType === t} className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold ${form.discountType === t ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-gray-200 text-gray-600'}`}>
                    {t === 'PERCENTAGE' ? 'Percentage' : 'Fixed amount'}
                  </button>
                ))}
              </div>
            </div>
            <div><label className={labelCls} htmlFor="c-val">{form.discountType === 'PERCENTAGE' ? 'Percent off (1–100)' : 'Amount off (₹)'}</label><input id="c-val" type="number" min={0} className={inputCls} value={form.value} onChange={(e) => set({ value: e.target.value })} />{err('value')}</div>
            <div><label className={labelCls} htmlFor="c-min">Minimum order value (₹, optional)</label><input id="c-min" type="number" min={0} className={inputCls} value={form.minOrderAmount} onChange={(e) => set({ minOrderAmount: e.target.value })} /></div>
            <div><label className={labelCls} htmlFor="c-max">Maximum discount (₹, optional)</label><input id="c-max" type="number" min={0} disabled={form.discountType === 'FIXED'} className={inputCls} value={form.discountType === 'FIXED' ? '' : form.maxDiscountAmount} onChange={(e) => set({ maxDiscountAmount: e.target.value })} /></div>
            <div><label className={labelCls} htmlFor="c-start">Starts</label><input id="c-start" type="datetime-local" className={inputCls} value={form.startsAt} onChange={(e) => set({ startsAt: e.target.value })} /></div>
            <div><label className={labelCls} htmlFor="c-end">Expires</label><input id="c-end" type="datetime-local" className={inputCls} value={form.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />{err('expiresAt')}</div>
            <div><label className={labelCls} htmlFor="c-limit">Total usage limit (blank = unlimited)</label><input id="c-limit" type="number" min={1} className={inputCls} value={form.usageLimit} onChange={(e) => set({ usageLimit: e.target.value })} /></div>
            <div><label className={labelCls} htmlFor="c-pcl">Uses per customer (blank = unlimited)</label><input id="c-pcl" type="number" min={1} className={inputCls} value={form.perCustomerLimit} onChange={(e) => set({ perCustomerLimit: e.target.value })} /></div>
            <div className="sm:col-span-2">
              <span className={labelCls}>Applies to</span>
              <div className="flex flex-wrap gap-2">
                {([['ALL', 'Entire store'], ['CATEGORIES', 'Specific categories'], ['PRODUCTS', 'Specific products']] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => set({ scope: v })} aria-pressed={form.scope === v} className={`rounded-lg border px-3 py-2 text-xs font-semibold ${form.scope === v ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-gray-200 text-gray-600'}`}>{l}</button>
                ))}
              </div>
              {form.scope === 'CATEGORIES' && (
                <div className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                  {(categories ?? []).map((c: any) => (
                    <label key={c.id} className="flex items-center gap-2"><input type="checkbox" checked={form.categoryIds.includes(c.id)} onChange={(e) => set({ categoryIds: e.target.checked ? [...form.categoryIds, c.id] : form.categoryIds.filter((x) => x !== c.id) })} /> {c.name}</label>
                  ))}
                  {err('categoryIds')}
                </div>
              )}
              {form.scope === 'PRODUCTS' && (
                <div className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                  {(products ?? []).map((p: any) => (
                    <label key={p.id} className="flex items-center gap-2"><input type="checkbox" checked={form.productIds.includes(p.id)} onChange={(e) => set({ productIds: e.target.checked ? [...form.productIds, p.id] : form.productIds.filter((x) => x !== p.id) })} /> {p.name} <span className="text-gray-400">{p.sku}</span></label>
                  ))}
                  {err('productIds')}
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 sm:col-span-2"><input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} /> Active (customers can use it between the start and expiry dates)</label>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        danger
        title={`Delete coupon ${toDelete?.code ?? ''}?`}
        message="Only unused coupons can be deleted. If it has been used on orders, deactivate it instead so order history stays intact."
        confirmLabel="Delete"
        loading={del.isPending}
        onConfirm={() => del.mutate(toDelete)}
        onClose={() => setToDelete(null)}
      />
    </div>
  );
}
