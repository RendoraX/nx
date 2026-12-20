'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { adminApi } from '@/services/admin.api';
import { Button, Card, ConfirmDialog, ErrorState, Pill, Skeleton, inputCls, labelCls } from '@/components/admin-ui';
import { apiError, dateTime } from '@/lib/format';

// Admin account settings: profile, password, and signed-in devices (all real API calls).
export default function SettingsPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const { data: me } = useQuery({ queryKey: ['me'], queryFn: adminApi.me });
  const { data: sessions, isLoading, error, refetch } = useQuery({ queryKey: ['sessions'], queryFn: adminApi.sessions });
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmNext, setConfirmNext] = useState('');
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);

  const pw = useMutation({
    mutationFn: () => adminApi.changePassword(current, next),
    onSuccess: () => { toast.success('Password changed. Other devices were signed out.'); setCurrent(''); setNext(''); setConfirmNext(''); refetch(); },
    onError: (e) => toast.error(apiError(e)),
  });
  const revoke = useMutation({
    mutationFn: (id: string) => adminApi.revokeSession(id),
    onSuccess: () => { toast.success('Device signed out.'); qc.invalidateQueries({ queryKey: ['sessions'] }); },
    onError: (e) => toast.error(apiError(e)),
  });
  const logoutAll = useMutation({
    mutationFn: adminApi.logoutAll,
    onSuccess: () => router.replace('/login'),
    onError: (e) => toast.error(apiError(e)),
  });

  const mismatch = confirmNext.length > 0 && next !== confirmNext;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Your account">
        {!me ? <Skeleton className="h-16" /> : (
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between"><dt className="text-gray-500">Name</dt><dd className="font-semibold">{me.name}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Email</dt><dd>{me.email}</dd></div>
            <div className="flex justify-between"><dt className="text-gray-500">Role</dt><dd><Pill tone="emerald">{me.role === 'SUPER_ADMIN' ? 'Super admin' : 'Admin'}</Pill></dd></div>
          </dl>
        )}
      </Card>

      <Card title="Change password">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); pw.mutate(); }}>
          <div><label className={labelCls} htmlFor="cur">Current password</label><input id="cur" type="password" autoComplete="current-password" className={inputCls} value={current} onChange={(e) => setCurrent(e.target.value)} required /></div>
          <div><label className={labelCls} htmlFor="new">New password (min. 8 characters)</label><input id="new" type="password" autoComplete="new-password" minLength={8} className={inputCls} value={next} onChange={(e) => setNext(e.target.value)} required /></div>
          <div><label className={labelCls} htmlFor="new2">Repeat new password</label><input id="new2" type="password" autoComplete="new-password" className={inputCls} value={confirmNext} onChange={(e) => setConfirmNext(e.target.value)} required />{mismatch && <p className="mt-1 text-[11px] text-rose-600">Passwords do not match.</p>}</div>
          <Button type="submit" loading={pw.isPending} disabled={!current || next.length < 8 || mismatch}>Update password</Button>
        </form>
      </Card>

      <Card title="Signed-in devices" className="lg:col-span-2" actions={<Button variant="secondary" onClick={() => setLogoutAllOpen(true)}>Sign out everywhere</Button>}>
        {error ? <ErrorState message={apiError(error)} onRetry={() => refetch()} /> : isLoading ? <Skeleton className="h-24" /> : (
          <ul className="divide-y divide-gray-100">
            {(sessions ?? []).map((s: any) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="min-w-0">
                  <span className="block truncate font-medium text-gray-800">{s.userAgent || 'Unknown device'}</span>
                  <span className="text-[11px] text-gray-500">IP {s.ipAddress ?? '—'} · signed in {dateTime(s.createdAt)} · last used {dateTime(s.lastUsedAt)}</span>
                </span>
                <Button variant="secondary" loading={revoke.isPending && revoke.variables === s.id} onClick={() => revoke.mutate(s.id)}>Sign out</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <ConfirmDialog open={logoutAllOpen} danger title="Sign out everywhere?" message="All sessions, including this one, will be ended." confirmLabel="Sign out everywhere" loading={logoutAll.isPending} onConfirm={() => logoutAll.mutate()} onClose={() => setLogoutAllOpen(false)} />
    </div>
  );
}
