// app/(auth)/layout.tsx
import React from 'react';
import { Sparkles } from 'lucide-react';
import { AnimatedBackground } from '@/components/ui/AnimatedBackground';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">

      {/* Rich dark-green gradient background */}
      <div className="absolute inset-0 bg-hero-gradient" />

      {/* Animated morphing blobs */}
      <AnimatedBackground variant="dark" />

      {/* Subtle grid overlay */}
      <div className="absolute inset-0 opacity-[0.04]"
        style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.4) 1px, transparent 1px)', backgroundSize: '48px 48px' }} />

      {/* Brand mark — top */}
      <div className="relative z-20 mb-8 flex flex-col items-center gap-2 animate-fade-in">
        <div className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-saffron glow-pulse"
          style={{ background: 'linear-gradient(135deg, rgba(214,154,56,0.25), rgba(214,154,56,0.10))', border: '1px solid rgba(214,154,56,0.35)' }}>
          <Sparkles className="w-6 h-6 text-[#D69A38]" />
        </div>
        <div className="text-center">
          <span className="font-serif text-2xl font-semibold text-[#F8F5EC] block">Shri Ayurved</span>
          <span className="text-[9px] font-mono uppercase tracking-[0.3em] text-[#D69A38]/70 block mt-0.5">Traditional Wellness</span>
        </div>
      </div>

      {/* Auth card container */}
      <div className="relative z-20 w-full flex justify-center animate-scale-in">
        {children}
      </div>

      {/* Bottom attribution */}
      <p className="relative z-20 mt-8 text-[10px] text-[#D4EAC8]/40 text-center tracking-wider">
        Trusted by families across India
      </p>
    </main>
  );
}
