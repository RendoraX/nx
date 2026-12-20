// components/auth/auth-card.tsx
'use client';
import React from 'react';

interface AuthCardProps {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}

export function AuthCard({ children, title, subtitle }: AuthCardProps) {
  return (
    <div className="w-full max-w-[440px] relative">
      {/* Outer glow */}
      <div className="absolute inset-[-1px] rounded-3xl pointer-events-none"
        style={{ background: 'linear-gradient(135deg, rgba(214,154,56,0.35), rgba(85,122,70,0.20), rgba(214,154,56,0.35))', filter: 'blur(0.5px)' }} />

      {/* Glass panel */}
      <div className="relative rounded-3xl p-7 sm:p-10"
        style={{ background: 'rgba(248,245,236,0.88)', backdropFilter: 'blur(28px) saturate(1.4)', border: '1px solid rgba(255,255,255,0.75)', boxShadow: '0 24px 80px rgba(26,52,38,0.25), 0 4px 16px rgba(26,52,38,0.15), inset 0 1px 0 rgba(255,255,255,0.90)' }}>

        {/* Thin accent line */}
        <div className="h-0.5 w-full rounded-full mb-7"
          style={{ background: 'linear-gradient(90deg, transparent, #D69A38, transparent)' }} />

        <div className="text-center mb-8">
          <h2 className="font-serif text-3xl font-normal text-[#292B27] tracking-tight mb-2">{title}</h2>
          {subtitle && <p className="text-[13px] text-[#6B6F66] leading-relaxed font-light max-w-xs mx-auto">{subtitle}</p>}
        </div>

        {children}
      </div>
    </div>
  );
}
