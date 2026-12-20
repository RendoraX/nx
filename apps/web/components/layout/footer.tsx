// components/layout/footer.tsx
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Mail, ShieldCheck, Truck, RefreshCw, MessageCircle, Sparkles } from 'lucide-react';
import { AnimatedBackground } from '@/components/ui/AnimatedBackground';
import { useLanguage } from '@/providers/LanguageProvider';

function InstagramIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.5" fill="currentColor" stroke="none" />
    </svg>
  );
}
function FacebookIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}
function YoutubeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22.54 6.42a2.78 2.78 0 0 0-1.95-1.96C18.88 4 12 4 12 4s-6.88 0-8.59.46A2.78 2.78 0 0 0 1.46 6.42 29 29 0 0 0 1 12a29 29 0 0 0 .46 5.58 2.78 2.78 0 0 0 1.95 1.96C5.12 20 12 20 12 20s6.88 0 8.59-.46a2.78 2.78 0 0 0 1.96-1.96A29 29 0 0 0 23 12a29 29 0 0 0-.46-5.58z" />
      <polygon points="9.75 15.02 15.5 12 9.75 8.98 9.75 15.02" />
    </svg>
  );
}

const NAV_COLS = [
  {
    heading: 'Explore',
    links: [
      { label: 'Our Philosophy', href: '/philosophy' },
      { label: 'Shop All Products', href: '/products' },
      { label: 'Custom Puja Kits', href: '/bespoke' },
      { label: 'Ayurvedic Products', href: '/products?categoryId=ayurveda' },
      { label: 'Pooja Essentials', href: '/products?categoryId=religious' },
      { label: 'Cold-Pressed Oils', href: '/products?categoryId=cold-oils' },
    ],
  },
  {
    heading: 'Help & Info',
    links: [
      { label: 'Shipping & Delivery', href: '/shipping' },
      { label: 'Returns & Refunds', href: '/returns' },
      { label: 'Product Information', href: '/purity' },
      { label: 'Contact Us', href: '/contact' },
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Service', href: '/terms' },
    ],
  },
];

export function Footer() {
  const { t } = useLanguage();
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  return (
    <footer className="relative overflow-hidden text-[#F8F5EC]">
      {/* Rich layered gradient background */}
      <div className="absolute inset-0 bg-dark-gradient" />
      {/* Animated morphing blobs */}
      <AnimatedBackground variant="dark" />
      {/* Grid overlay */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none"
        style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.3) 1px, transparent 1px)', backgroundSize: '48px 48px' }} />

      {/* ── Trust bar ── */}
      <div className="relative border-b border-white/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 md:grid-cols-4 gap-5">
          {[
            { icon: ShieldCheck, label: 'Quality Verified', desc: 'AYUSH & FSSAI standards' },
            { icon: Truck, label: 'Pan-India Delivery', desc: 'Shipped with care' },
            { icon: RefreshCw, label: '7-Day Returns', desc: 'Hassle-free policy' },
            { icon: MessageCircle, label: 'Customer Support', desc: 'WhatsApp available' },
          ].map(({ icon: Icon, label, desc }) => (
            <div key={label} className="flex items-center gap-3">
              <div className="p-2 rounded-xl flex-shrink-0" style={{ background: 'rgba(255,255,255,0.08)' }}>
                <Icon className="h-4 w-4 text-[#D69A38]" />
              </div>
              <div>
                <p className="text-[11px] font-bold text-[#F8F5EC]">{t(label)}</p>
                <p className="text-[9px] text-[#D4EAC8]/50">{t(desc)}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Main grid ── */}
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">

        {/* Brand column */}
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
              style={{ background: 'linear-gradient(135deg, rgba(214,154,56,0.25), rgba(214,154,56,0.10))', border: '1px solid rgba(214,154,56,0.30)' }}>
              <Sparkles className="w-4 h-4 text-[#D69A38]" />
            </div>
            <div>
              <span className="font-serif text-xl font-semibold text-[#F8F5EC] block">Shri Ayurved</span>
              <span className="text-[8px] font-mono uppercase tracking-[0.25em] text-[#D69A38]/60 block">Traditional Wellness</span>
            </div>
          </div>

          <p className="text-[12px] text-[#D4EAC8]/60 leading-relaxed">
            {t('Trusted Ayurvedic products and traditional essentials, selected with care and clear product information for every Indian home.')}
          </p>

          <a href="mailto:hello@shriayurved.in"
            className="flex items-center gap-2 text-[11px] text-[#D4EAC8]/60 hover:text-[#D69A38] transition-colors">
            <Mail className="w-3.5 h-3.5" /> hello@shriayurved.in
          </a>

          <div className="flex items-center gap-3">
            {[
              { Icon: InstagramIcon, label: 'Instagram' },
              { Icon: FacebookIcon,  label: 'Facebook' },
              { Icon: YoutubeIcon,   label: 'YouTube' },
            ].map(({ Icon, label }) => (
              <a key={label} href="#" aria-label={label}
                className="p-2 rounded-xl transition-all duration-200 text-[#D4EAC8]/50 hover:text-[#D69A38]"
                style={{ border: '1px solid rgba(255,255,255,0.10)' }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'rgba(214,154,56,0.10)'; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(214,154,56,0.25)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = ''; (e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.10)'; }}>
                <Icon className="w-4 h-4" />
              </a>
            ))}
          </div>
        </div>

        {/* Nav columns */}
        {NAV_COLS.map(({ heading, links }) => (
          <div key={heading}>
            <h4 className="text-[9px] font-bold uppercase tracking-[0.3em] text-[#D69A38] mb-5">{t(heading)}</h4>
            <ul className="space-y-2.5">
              {links.map(({ label, href }) => (
                <li key={label}>
                  <Link href={href} className="text-[12px] text-[#D4EAC8]/60 hover:text-[#F8F5EC] transition-colors">
                    {t(label)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        {/* Newsletter */}
        <div>
          <h4 className="text-[9px] font-bold uppercase tracking-[0.3em] text-[#D69A38] mb-5">{t('Stay Updated')}</h4>
          <p className="text-[12px] text-[#D4EAC8]/60 leading-relaxed mb-4">
            {t('New products, seasonal collections and wellness tips.')}
          </p>

          {subscribed ? (
            <div className="flex items-center gap-2 text-[12px] text-[#7AAE6A] font-semibold py-2.5 px-4 rounded-2xl"
              style={{ background: 'rgba(122,174,106,0.12)', border: '1px solid rgba(122,174,106,0.25)' }}>
              <CheckCircle2 className="w-4 h-4" /> {t("You're subscribed!")}
            </div>
          ) : (
            <form onSubmit={e => { e.preventDefault(); if (email) setSubscribed(true); }} className="space-y-2">
              <input type="email" required value={email} onChange={e => setEmail(e.target.value)}
                placeholder={t('Your email address')}
                className="w-full text-[12px] px-4 py-2.5 rounded-xl text-[#F8F5EC] placeholder-[#D4EAC8]/35 transition-all focus:outline-none"
                style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)' }}
                onFocus={e => { e.currentTarget.style.borderColor = 'rgba(214,154,56,0.40)'; e.currentTarget.style.background = 'rgba(255,255,255,0.12)'; }}
                onBlur={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)'; e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; }} />
              <button type="submit"
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-[11px] font-bold uppercase tracking-widest text-[#1A3426] transition-all btn-saffron shimmer-btn">
                {t('Subscribe')} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-white/8">
            <p className="text-[9px] uppercase tracking-[0.25em] text-[#D69A38] font-bold mb-3">{t('Certifications')}</p>
            <div className="flex flex-wrap gap-2">
              {['AYUSH', 'FSSAI', 'GMP'].map(cert => (
                <span key={cert} className="text-[9px] font-bold px-2.5 py-1 rounded-lg uppercase tracking-widest"
                  style={{ border: '1px solid rgba(255,255,255,0.15)', color: 'rgba(212,234,200,0.50)' }}>
                  {cert}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── Bottom bar ── */}
      <div className="relative border-t border-white/8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-[9px] tracking-widest uppercase"
          style={{ color: 'rgba(212,234,200,0.35)' }}>
          <span>© 2026 Shri Ayurved. All rights reserved.</span>
          <div className="flex items-center gap-4">
            {['Privacy', 'Terms', 'Sitemap'].map(label => (
              <Link key={label} href={`/${label.toLowerCase()}`} className="hover:text-[#D69A38] transition-colors">{label}</Link>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
