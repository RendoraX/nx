'use client';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard, FolderTree, ShoppingBag, Box, ShoppingCart, Ticket, Truck, Users, BarChart3, Settings,
  Menu, X, KeyIcon, LogOut, Loader2, AlertTriangle, Clock, Award,
} from 'lucide-react';
import { adminApi } from '@/services/admin.api';
import { APP_URLS } from '@/lib/format';
import '../globals.css';

type NavItem = { name: string; path: string; icon: React.ComponentType<{ className?: string }> };
type NavGroup = { group: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    group: 'Dashboard',
    items: [
      { name: 'Overview', path: '/dashboard', icon: LayoutDashboard },
      { name: 'Analytics', path: '/analytics', icon: BarChart3 },
    ],
  },
  {
    group: 'Catalog',
    items: [
      { name: 'Categories', path: '/categories', icon: FolderTree },
      { name: 'Products', path: '/products', icon: ShoppingBag },
      { name: 'Inventory', path: '/inventory', icon: Box },
      { name: 'Custom Kit', path: '/custom-kit', icon: KeyIcon },
    ],
  },
  {
    group: 'Sales',
    items: [
      { name: 'Orders', path: '/orders', icon: ShoppingCart },
      { name: 'Discounts & Coupons', path: '/coupons', icon: Ticket },
    ],
  },
  { group: 'Operations', items: [{ name: 'Delivery Partners', path: '/delivery', icon: Truck }] },
  { group: 'Customers', items: [{ name: 'Customers', path: '/users', icon: Users }] },
];

// Quick links into sections of the overview page.
const QUICK = [
  { name: 'Pending orders', href: '/orders?status=PENDING', icon: Clock },
  { name: 'Awaiting a partner', href: '/orders?assignment=awaiting', icon: Truck },
  { name: 'Low stock', href: '/dashboard#low-stock', icon: AlertTriangle },
  { name: 'Best sellers', href: '/dashboard#best-sellers', icon: Award },
];

function titleFor(pathname: string) {
  if (pathname === '/settings') return 'Settings';
  for (const g of NAV) for (const i of g.items) if (pathname === i.path || pathname.startsWith(i.path + '/')) return i.name;
  return 'Overview';
}

export default function MainAppLayout({ children }: { children?: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? '/dashboard';
  const [menuOpen, setMenuOpen] = useState(false);
  const [me, setMe] = useState<{ name: string; email: string; role: string } | null>(null);
  const [state, setState] = useState<'checking' | 'ok' | 'forbidden'>('checking');

  // Server-side session check: only ADMIN / SUPER_ADMIN may use this app. (The API enforces the
  // same on every admin endpoint; this just routes people to the right place.)
  useEffect(() => {
    adminApi
      .me()
      .then((user) => {
        if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') {
          setMe(user);
          setState('ok');
        } else {
          setMe(user);
          setState('forbidden');
        }
      })
      .catch(() => router.replace('/login'));
  }, [router]);

  useEffect(() => setMenuOpen(false), [pathname]);

  async function signOut() {
    await adminApi.logout().catch(() => undefined);
    router.replace('/login');
  }

  if (state === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 text-xs text-gray-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-emerald-600" /> Checking your session…
      </div>
    );
  }

  if (state === 'forbidden') {
    const target = me?.role === 'DELIVERY' ? { url: APP_URLS.delivery, label: 'Open the delivery app' } : { url: APP_URLS.web, label: 'Go to the shop' };
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
        <div className="max-w-sm rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-base font-bold text-gray-900">This area is for store administrators</h1>
          <p className="mt-2 text-xs text-gray-500">You are signed in as {me?.email}, which does not have admin access.</p>
          <div className="mt-5 flex flex-col gap-2">
            <a href={target.url} className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700">{target.label}</a>
            <button onClick={signOut} className="rounded-lg border border-gray-200 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">Sign in with another account</button>
          </div>
        </div>
      </div>
    );
  }

  const active = (path: string) => pathname === path || pathname.startsWith(path + '/');
  const initials = (me?.name ?? 'A').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="relative flex min-h-screen flex-col overflow-x-hidden bg-gray-50 font-sans text-gray-800 lg:flex-row">
      <header className="sticky top-0 z-50 flex h-14 w-full shrink-0 items-center justify-between border-b border-gray-200 bg-white px-4 lg:hidden">
        <span className="text-sm font-bold tracking-tight text-gray-900">Shri Vishwanath <span className="font-medium text-emerald-700">Admin</span></span>
        <button onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle menu" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100">
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 transform flex-col justify-between border-r border-gray-200 bg-white shadow-sm transition-transform duration-200 lg:static lg:z-auto lg:h-screen lg:translate-x-0 ${
          menuOpen ? 'top-14 translate-x-0 lg:top-0' : '-translate-x-full'
        }`}
      >
        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          <Link href="/dashboard" className="hidden px-2 py-1 lg:block">
            <span className="block text-base font-bold tracking-tight text-gray-900">Shri Vishwanath</span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Store admin</span>
          </Link>
          <nav className="space-y-4" aria-label="Admin">
            {NAV.map((g) => (
              <div key={g.group}>
                <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">{g.group}</p>
                <div className="space-y-0.5">
                  {g.items.map((i) => (
                    <Link
                      key={i.path}
                      href={i.path}
                      aria-current={active(i.path) ? 'page' : undefined}
                      className={`flex items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition ${
                        active(i.path) ? 'bg-emerald-50 font-semibold text-emerald-700' : 'text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      <i.icon className="h-4 w-4" />
                      {i.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            <div>
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-gray-400">Quick links</p>
              <div className="space-y-0.5">
                {QUICK.map((q) => (
                  <Link key={q.name} href={q.href} className="flex items-center gap-2.5 rounded-md px-3 py-1.5 text-xs text-gray-500 hover:bg-gray-50">
                    <q.icon className="h-3.5 w-3.5" />
                    {q.name}
                  </Link>
                ))}
              </div>
            </div>
            <Link
              href="/settings"
              className={`flex items-center gap-2.5 rounded-md border-t border-gray-100 px-3 pt-3 text-sm ${active('/settings') ? 'font-semibold text-emerald-700' : 'text-gray-600'}`}
            >
              <Settings className="h-4 w-4" /> Settings
            </Link>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-gray-100 bg-gray-50/50 p-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">{initials}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-gray-900">{me?.name}</p>
            <p className="truncate text-[10px] text-gray-500">{me?.email}</p>
          </div>
          <button onClick={signOut} title="Sign out" aria-label="Sign out" className="rounded-md p-1.5 text-gray-500 hover:bg-gray-100 hover:text-rose-600">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {menuOpen && <div className="fixed inset-0 top-14 z-30 bg-black/20 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6 lg:h-screen lg:p-8">
        <div className="mx-auto w-full max-w-[1400px]">
          <header className="mb-5">
            <div className="mb-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-600">Admin</div>
            <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{titleFor(pathname)}</h1>
          </header>
          {children}
        </div>
      </main>
    </div>
  );
}
