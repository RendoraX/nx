// components/account/checkout/checkoutButton.tsx
'use client';

import React, { useRef, useEffect } from 'react';
import { ChevronRight, Loader2, ShieldCheck, Check } from 'lucide-react';
import { useClickAnimation } from '@/hooks/useClickAnimation';

interface CheckoutButtonProps {
  onPlaceOrder: () => void;
  isSubmitting: boolean;
  isDisabled: boolean;
  label?: string;
  /** If true, shows success state */
  success?: boolean;
}

export default function CheckoutButton({
  onPlaceOrder,
  isSubmitting,
  isDisabled,
  label = 'Confirm Order',
  success = false,
}: CheckoutButtonProps) {
  const btnRef      = useRef<HTMLButtonElement>(null);
  const shieldRef   = useRef<HTMLSpanElement>(null);
  const checkRef    = useRef<HTMLSpanElement>(null);
  const { burst, iconAnim } = useClickAnimation();

  const handleClick = () => {
    if (isDisabled || isSubmitting) return;

    // ── 3D effects ──
    // 1. Big particle burst
    burst(btnRef.current, 'saffron', 16);
    // 2. Shield icon 3D pop
    if (shieldRef.current) iconAnim(shieldRef.current, 'spin');
    // 3. Button press
    if (btnRef.current) {
      btnRef.current.classList.add('pressing');
      setTimeout(() => btnRef.current?.classList.remove('pressing'), 220);
    }

    onPlaceOrder();
  };

  // Glow burst on success
  useEffect(() => {
    if (success && btnRef.current) {
      burst(btnRef.current, 'saffron', 20);
      btnRef.current.classList.add('glow-burst');
      setTimeout(() => btnRef.current?.classList.remove('glow-burst'), 600);
      if (checkRef.current) iconAnim(checkRef.current, 'pop');
    }
  }, [success, burst, iconAnim]);

  return (
    <button
      ref={btnRef}
      type="button"
      disabled={isDisabled || isSubmitting}
      onClick={handleClick}
      aria-busy={isSubmitting}
      className={`
        relative flex h-14 w-full items-center justify-center gap-3 overflow-hidden
        rounded-2xl text-[12px] font-bold uppercase tracking-[0.18em]
        text-[#1A3426] transition-all duration-200
        btn-3d btn-3d-saffron shimmer-btn
        disabled:cursor-not-allowed disabled:opacity-55
        focus-visible:outline-2 focus-visible:outline-[#D69A38]
      `}
      style={{
        background: success
          ? 'linear-gradient(135deg, #244B35, #3D7A56)'
          : 'linear-gradient(135deg, #C8882A 0%, #D69A38 50%, #E8B84B 100%)',
        color: success ? '#F8F5EC' : '#1A3426',
      }}
    >
      {/* Inner highlight line */}
      <span className="absolute inset-x-0 top-0 h-px"
        style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent)' }} />

      {isSubmitting ? (
        <span className="flex items-center gap-2.5">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Placing your order…</span>
        </span>
      ) : success ? (
        <span className="flex items-center gap-2.5">
          <span ref={checkRef} className="inline-flex">
            <Check className="w-5 h-5 success-bounce" />
          </span>
          <span>Order placed!</span>
        </span>
      ) : (
        <span className="flex items-center gap-2.5">
          <span ref={shieldRef} className="inline-flex perspective-scene">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <span>{label}</span>
          <ChevronRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
      )}

      {/* Bottom edge shadow strip (3D depth illusion) */}
      <span className="absolute inset-x-0 bottom-0 h-1.5 rounded-b-2xl"
        style={{ background: 'rgba(0,0,0,0.12)' }} />
    </button>
  );
}
