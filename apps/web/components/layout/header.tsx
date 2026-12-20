// components/layout/header.tsx
'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthContext } from '../../providers/AuthProviders';
import { useCart } from '../../providers/CartProvider';
import { useLanguage } from '../../providers/LanguageProvider';
import type { Language } from '../../providers/LanguageProvider';
import {
  Search, Globe, Heart, ShoppingBag, User, LogOut, Loader2,
  Package, MapPin, Laptop, Star, Bell, Settings, ChevronDown,
  Sparkles, Menu, X, Compass, Home, Layers
} from 'lucide-react';

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen]     = useState(false);
  const [searchQuery, setSearchQuery]       = useState('');
  const [searchFocused, setSearchFocused]   = useState(false);
  const [scrolled, setScrolled]             = useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchRef   = useRef<HTMLInputElement>(null);
  const pathname    = usePathname();
  const router      = useRouter();

  const { user, loading, isAuthenticated, logout } = useAuthContext();
  const { cart }     = useCart();
  const { language, setLanguage, t } = useLanguage();

  const cartItemCount  = cart?.itemCount || 0;
  const isHomeActive   = pathname === '/';
  const isShopActive   = pathname.startsWith('/products');
  const isKitActive    = pathname.startsWith('/bespoke');
  const isWishActive   = pathname.startsWith('/account/wishlist');
  const isCartActive   = pathname.startsWith('/account/cart');
  const isAccActive    = pathname.startsWith('/account') && !isWishActive && !isCartActive;
  const isAuthPage     = pathname === '/login' || pathname === '/register';

  const cartHref = loading ? '#' : isAuthenticated ? '/account/cart' : '/login?redirectTo=%2Faccount%2Fcart';

  // Scroll detection for glass depth effect
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Click outside dropdown
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === '/' && !['INPUT','TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === 'Escape') { searchRef.current?.blur(); setDropdownOpen(false); setMobileMenuOpen(false); }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  const handleSearch = useCallback((e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (q) { router.push(`/products?search=${encodeURIComponent(q)}`); setSearchQuery(''); searchRef.current?.blur(); }
  }, [searchQuery, router]);

  if (isAuthPage) return null;

  return (
    <>
      {/* ── Announcement bar ── */}
      <div className="relative overflow-hidden bg-dark-gradient text-xs py-2.5 px-4 text-center tracking-widest uppercase font-semibold"
        style={{ background: 'linear-gradient(90deg, #1A3426 0%, #244B35 40%, #2D5E42 70%, #1A3426 100%)' }}
      >
        {/* Shimmer sweep */}
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'linear-gradient(90deg, transparent 0%, rgba(214,154,56,0.08) 50%, transparent 100%)', animation: 'shimmerBar 4s ease-in-out infinite' }} />
        <span className="relative text-[#F8F5EC]/90 text-[10px]">
          <span className="text-[#D69A38]">✦</span>
          {' '}Free Delivery on Orders ₹499+{' '}
          <span className="hidden sm:inline text-[#D69A38]/60 mx-2">·</span>
          <span className="hidden sm:inline">Traditional Sourcing · AYUSH Quality</span>
          {' '}<span className="text-[#D69A38]">✦</span>
        </span>
      </div>

      {/* ── Main header ── */}
      <header className={`sticky top-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'glass shadow-premium border-b border-white/40'
          : 'bg-[#FDFBF6]/80 backdrop-blur-md border-b border-[#EDE8D8]/60'
      }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">

          {/* Mobile menu button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 lg:hidden text-[#292B27] hover:text-[#244B35] rounded-xl hover:bg-[#244B35]/8 transition-all"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          {/* Logo */}
          <Link href="/" className="flex-shrink-0 group">
            <div className="flex items-center gap-2.5">
              {/* Brand mark */}
              <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 shadow-green-glow"
                style={{ background: 'linear-gradient(135deg, #244B35 0%, #3D7A56 100%)' }}
              >
                <Sparkles className="w-4 h-4 text-[#D69A38]" />
              </div>
              <div className="leading-none">
                <span className="font-serif text-[18px] font-semibold tracking-tight text-gradient-green block"
                  style={{ WebkitTextFillColor: 'initial', background: 'none', color: '#244B35' }}>
                  Shri Ayurved
                </span>
                <span className="text-[8px] font-mono uppercase tracking-[0.25em] text-[#D69A38]/80 block mt-px hidden sm:block">
                  Traditional Wellness
                </span>
              </div>
            </div>
          </Link>

          {/* Desktop search */}
          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-sm relative">
            <input
              ref={searchRef}
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setSearchFocused(false)}
              placeholder={t('Search herbs, oils, puja items…')}
              className={`w-full text-[12px] rounded-2xl pl-4 pr-11 py-2.5 transition-all duration-300 font-medium text-[#292B27] placeholder-[#9A7458]/60
                ${searchFocused
                  ? 'bg-white border border-[#557A46] shadow-[0_0_0_3px_rgba(85,122,70,0.12)]'
                  : 'bg-[#F8F5EC]/70 border border-[#EDE8D8] hover:border-[#D69A38]/40'
                }`}
              aria-label="Search products"
            />
            <button type="submit" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A7458] hover:text-[#244B35] transition-colors">
              <Search className="h-4 w-4" />
            </button>
            {!searchFocused && !searchQuery && (
              <span className="absolute right-9 top-1/2 -translate-y-1/2 text-[9px] text-[#D69A38]/50 font-mono hidden lg:block pointer-events-none">/</span>
            )}
          </form>

          {/* Desktop nav + icons */}
          <div className="hidden lg:flex items-center gap-1">
            <nav className="flex items-center gap-6 mr-4">
              {[
                { href: '/philosophy', label: t('Philosophy') },
                { href: '/products', label: t('Shop') },
                { href: '/bespoke', label: t('Custom Kit') },
              ].map(({ href, label }) => (
                <Link key={href} href={href}
                  className={`text-[11px] font-semibold uppercase tracking-[0.15em] transition-all duration-200 pb-0.5 relative group
                    ${pathname.startsWith(href) && href !== '/' ? 'text-[#244B35]' : 'text-[#6B6F66] hover:text-[#244B35]'}`}
                >
                  {label}
                  <span className={`absolute -bottom-0.5 left-0 h-0.5 rounded-full transition-all duration-300
                    ${pathname.startsWith(href) && href !== '/' ? 'w-full bg-[#D69A38]' : 'w-0 bg-[#D69A38] group-hover:w-full'}`} />
                </Link>
              ))}
            </nav>

            <div className="h-5 w-px bg-[#EDE8D8] mx-1" />

            {/* Language */}
            <label className="flex items-center gap-1 text-[#6B6F66] hover:text-[#244B35] cursor-pointer transition-colors px-2 py-1 rounded-lg hover:bg-[#244B35]/5">
              <Globe className="h-3.5 w-3.5" />
              <select value={language} onChange={e => setLanguage(e.target.value as Language)}
                className="bg-transparent text-[10px] font-semibold uppercase tracking-widest focus:outline-none cursor-pointer text-[#6B6F66]"
                aria-label="Language">
                <option value="en">EN</option>
                <option value="hi">हिंदी</option>
                <option value="mr">मराठी</option>
                <option value="gu">ગુ</option>
                <option value="sa">सं</option>
              </select>
            </label>

            {/* Wishlist */}
            <Link href={isAuthenticated ? '/account/wishlist' : '/login?redirectTo=/account/wishlist'}
              className="p-2 text-[#6B6F66] hover:text-[#244B35] hover:bg-[#244B35]/8 rounded-xl transition-all"
              aria-label="Wishlist">
              <Heart className="h-4 w-4" />
            </Link>

            {/* Cart */}
            <Link href={cartHref} onClick={e => { if (loading) e.preventDefault(); }}
              className="relative p-2 text-[#6B6F66] hover:text-[#244B35] hover:bg-[#244B35]/8 rounded-xl transition-all"
              aria-label={`Cart${cartItemCount > 0 ? ` (${cartItemCount})` : ''}`}>
              <ShoppingBag className="h-4 w-4" />
              {cartItemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center leading-none animate-scale-in"
                  style={{ background: 'linear-gradient(135deg, #C8882A, #D69A38)', color: '#fff' }}>
                  {cartItemCount > 99 ? '99+' : cartItemCount}
                </span>
              )}
            </Link>

            {/* Account */}
            <div className="relative" ref={dropdownRef}>
              {loading ? (
                <div className="p-2"><Loader2 className="h-4 w-4 animate-spin text-[#9A7458]" /></div>
              ) : isAuthenticated ? (
                <>
                  <button onClick={() => setDropdownOpen(!dropdownOpen)}
                    className="flex items-center gap-1.5 p-2 text-[#6B6F66] hover:text-[#244B35] hover:bg-[#244B35]/8 rounded-xl transition-all focus:outline-none"
                    aria-expanded={dropdownOpen}>
                    <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white flex-shrink-0"
                      style={{ background: 'linear-gradient(135deg, #244B35, #557A46)' }}>
                      {user?.name?.[0]?.toUpperCase() || <User className="h-3.5 w-3.5" />}
                    </div>
                    <ChevronDown className={`h-3 w-3 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`} />
                  </button>

                  {dropdownOpen && (
                    <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl overflow-hidden z-50 animate-slide-down shadow-premium glass"
                      role="menu">
                      <div className="px-4 py-3 border-b border-white/40">
                        <div className="text-[9px] uppercase font-bold tracking-widest text-[#9A7458]">{t('Signed in as')}</div>
                        <div className="text-sm font-serif font-semibold text-[#244B35] truncate mt-0.5">{user?.name}</div>
                      </div>
                      <div className="py-1">
                        {[
                          { href: '/account', icon: Settings, label: t('Account Settings') },
                          { href: '/account?tab=orders', icon: Package, label: t('Order History') },
                          { href: '/account?tab=addresses', icon: MapPin, label: t('Saved Addresses') },
                          { href: '/account?tab=sessions', icon: Laptop, label: t('Devices') },
                          { href: '/account?tab=reviews', icon: Star, label: t('My Reviews') },
                          { href: '/account?tab=notifications', icon: Bell, label: t('Notifications') },
                        ].map(({ href, icon: Icon, label }) => (
                          <Link key={href} href={href} role="menuitem" onClick={() => setDropdownOpen(false)}
                            className="flex items-center gap-2.5 px-4 py-2 text-[11px] font-medium text-[#6B6F66] hover:text-[#244B35] hover:bg-[#244B35]/6 transition-colors">
                            <Icon className="h-3.5 w-3.5 text-[#D69A38]" />
                            {label}
                          </Link>
                        ))}
                      </div>
                      <div className="border-t border-white/40 py-1">
                        <button onClick={() => { logout(); setDropdownOpen(false); }}
                          className="w-full flex items-center gap-2.5 px-4 py-2 text-[11px] font-semibold text-red-600 hover:bg-red-50/60 transition-colors text-left">
                          <LogOut className="h-3.5 w-3.5" />
                          {t('Sign Out')}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <Link href="/login" className="p-2 text-[#6B6F66] hover:text-[#244B35] hover:bg-[#244B35]/8 rounded-xl transition-all">
                  <User className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>

          {/* Mobile: cart icon */}
          <div className="flex items-center gap-1 lg:hidden">
            <Link href={cartHref} className="relative p-2 text-[#6B6F66]" aria-label="Cart">
              <ShoppingBag className="h-5 w-5" />
              {cartItemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 px-0.5 rounded-full text-[9px] font-bold flex items-center justify-center"
                  style={{ background: 'linear-gradient(135deg, #C8882A, #D69A38)', color: '#fff' }}>
                  {cartItemCount > 9 ? '9+' : cartItemCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Mobile search bar */}
        <div className="md:hidden border-t border-[#EDE8D8]/60 px-4 py-2">
          <form onSubmit={handleSearch} className="relative">
            <input type="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('Search products…')}
              className="w-full bg-[#F8F5EC]/70 border border-[#EDE8D8] text-[12px] rounded-xl pl-4 pr-10 py-2.5 focus:outline-none focus:border-[#557A46] text-[#292B27] placeholder-[#9A7458]/60" />
            <button type="submit" className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9A7458]">
              <Search className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Mobile slide menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#EDE8D8]/60 glass px-6 py-5 space-y-5 animate-slide-down">
            <nav className="space-y-1">
              {[
                { href: '/', label: t('Home') },
                { href: '/philosophy', label: t('Philosophy') },
                { href: '/products', label: t('Shop All Products') },
                { href: '/bespoke', label: t('Custom Puja Kit') },
              ].map(({ href, label }) => (
                <Link key={href} href={href} onClick={() => setMobileMenuOpen(false)}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-semibold transition-all ${
                    pathname === href || (pathname.startsWith(href) && href !== '/')
                      ? 'bg-[#244B35]/8 text-[#244B35]'
                      : 'text-[#292B27] hover:bg-[#244B35]/5 hover:text-[#244B35]'
                  }`}>
                  {label}
                </Link>
              ))}
            </nav>
            <div className="pt-2 border-t border-[#EDE8D8]/60">
              {loading ? (
                <div className="flex items-center gap-2 text-[#9A7458] text-xs"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>
              ) : isAuthenticated ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-[#244B35]/6">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white"
                      style={{ background: 'linear-gradient(135deg, #244B35, #557A46)' }}>
                      {user?.name?.[0]?.toUpperCase()}
                    </div>
                    <span className="text-sm font-semibold text-[#244B35]">{user?.name}</span>
                  </div>
                  <button onClick={() => { logout(); setMobileMenuOpen(false); }}
                    className="w-full py-2.5 bg-red-50 text-red-700 text-[12px] font-bold uppercase tracking-wider rounded-xl border border-red-100">
                    {t('Sign Out')}
                  </button>
                </div>
              ) : (
                <Link href="/login" onClick={() => setMobileMenuOpen(false)}
                  className="block text-center w-full py-3 btn-primary rounded-xl text-[12px] font-bold shimmer-btn">
                  {t('Sign In')}
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {/* ── Mobile bottom navigation ── */}
      <nav aria-label="Mobile navigation"
        className="fixed inset-x-3 bottom-3 z-[60] grid grid-cols-6 rounded-3xl px-1.5 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] lg:hidden glass shadow-premium border border-white/50"
        style={{ background: 'rgba(248, 245, 236, 0.92)' }}>
        {[
          { href: '/', label: t('Home'), icon: Compass, active: isHomeActive },
          { href: '/products', label: t('Shop'), icon: ShoppingBag, active: isShopActive },
          { href: '/bespoke', label: 'Kit', icon: Sparkles, active: isKitActive },
          { href: isAuthenticated ? '/account/wishlist' : '/login?redirectTo=/account/wishlist', label: t('Save'), icon: Heart, active: isWishActive },
          { href: cartHref, label: t('Cart'), icon: ShoppingBag, active: isCartActive, badge: cartItemCount },
          { href: loading ? '#' : isAuthenticated ? '/account' : '/login?redirectTo=/account', label: t('Me'), icon: loading ? Loader2 : User, active: isAccActive },
        ].map(({ href, label, icon: Icon, active, badge }) => (
          <Link key={href + label} href={href} aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-12 rounded-2xl transition-all ${
              active ? 'text-[#244B35]' : 'text-[#6B6F66] hover:text-[#244B35]'
            }`}>
            <span className={`relative flex h-8 w-8 items-center justify-center rounded-full transition-all duration-500 ${
              active ? '-translate-y-2 shadow-green-glow ring-4 ring-[#FDFBF6]' : ''
            }`} style={active ? { background: 'linear-gradient(135deg, #244B35, #3D7A56)' } : {}}>
              <Icon className={`h-4 w-4 stroke-[1.5] ${active ? 'text-[#D69A38]' : ''}`} />
              {badge !== undefined && badge > 0 && !active && (
                <span className="absolute -top-1 -right-1 h-4 min-w-4 px-0.5 rounded-full text-[8px] font-bold flex items-center justify-center leading-none"
                  style={{ background: 'linear-gradient(135deg, #C8882A, #D69A38)', color: '#fff' }}>
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </span>
            <span className={`text-[9px] font-semibold uppercase tracking-[0.1em] transition-all duration-500 ${active ? '-translate-y-1' : ''}`}>
              {label}
            </span>
          </Link>
        ))}
      </nav>
    </>
  );
}
