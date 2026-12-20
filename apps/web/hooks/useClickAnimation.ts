// hooks/useClickAnimation.ts
// Fires 3D click animations: particle burst, ripple ring, icon 3D effect.
// Pure client-side. No external library. Zero impact on business logic.
'use client';

import { useCallback } from 'react';

type Palette = 'saffron' | 'green' | 'white';

interface BurstOptions {
  /** Element to burst from (button/icon ref) */
  el: HTMLElement | null;
  /** Colour palette */
  palette?: Palette;
  /** Number of particles */
  count?: number;
  /** Spread radius in px */
  spread?: number;
}

interface RippleOptions {
  el: HTMLElement | null;
  palette?: Palette;
  size?: number;
}

/** Inject a particle burst from the centre of `el` */
export function fireParticleBurst({ el, palette = 'saffron', count = 10, spread = 55 }: BurstOptions) {
  if (!el || typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const rect = el.getBoundingClientRect();
  const cx   = rect.left + rect.width  / 2;
  const cy   = rect.top  + rect.height / 2;

  const colorClass = palette === 'saffron' ? 'burst-saffron'
                   : palette === 'green'   ? 'burst-green'
                   : 'burst-white';

  for (let i = 0; i < count; i++) {
    const angle  = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const dist   = spread * (0.5 + Math.random() * 0.9);
    const px     = Math.round(Math.cos(angle) * dist);
    const py     = Math.round(Math.sin(angle) * dist);
    const size   = 4 + Math.random() * 5;
    const dur    = 0.45 + Math.random() * 0.3;
    const delay  = Math.random() * 0.08;

    const dot = document.createElement('span');
    dot.className = `burst-particle ${colorClass}`;
    dot.style.cssText = `
      left: ${cx - size / 2 + window.scrollX}px;
      top:  ${cy - size / 2 + window.scrollY}px;
      width: ${size}px;
      height: ${size}px;
      --px: ${px}px;
      --py: ${py}px;
      --dur: ${dur}s;
      animation-delay: ${delay}s;
      position: fixed;
    `;
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), (dur + delay + 0.1) * 1000);
  }
}

/** Inject a ripple ring from the centre of `el` */
export function fireRipple({ el, palette = 'saffron', size = 60 }: RippleOptions) {
  if (!el || typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const rect = el.getBoundingClientRect();
  const cx   = rect.left + rect.width  / 2;
  const cy   = rect.top  + rect.height / 2;

  const rippleClass = palette === 'saffron' ? 'ripple-saffron'
                    : palette === 'green'   ? 'ripple-green'
                    : 'ripple-white';

  const ring = document.createElement('span');
  ring.className = `ripple-ring ${rippleClass}`;
  ring.style.cssText = `
    left:   ${cx - size / 2 + window.scrollX}px;
    top:    ${cy - size / 2 + window.scrollY}px;
    width:  ${size}px;
    height: ${size}px;
    position: fixed;
  `;
  document.body.appendChild(ring);
  setTimeout(() => ring.remove(), 700);
}

/** Add 3D icon class and auto-remove it after animation ends */
export function fireIconAnimation(
  iconEl: HTMLElement | null,
  type: 'spin' | 'pop' | 'heart' | 'cart' = 'pop',
  durationMs = 600
) {
  if (!iconEl) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const cls = type === 'spin'  ? 'icon-spin-3d'
            : type === 'pop'   ? 'icon-pop-3d'
            : type === 'heart' ? 'icon-heart-bounce'
            : 'icon-cart-wobble';

  iconEl.classList.remove(cls);
  // force reflow so re-adding the class restarts the animation
  void (iconEl as any).offsetWidth;
  iconEl.classList.add(cls);
  setTimeout(() => iconEl.classList.remove(cls), durationMs);
}

/** Convenience hook that wraps the three functions */
export function useClickAnimation() {
  const burst = useCallback((el: HTMLElement | null, palette?: Palette, count?: number) => {
    fireParticleBurst({ el, palette, count });
    fireRipple({ el, palette });
  }, []);

  const iconAnim = useCallback((
    el: HTMLElement | null,
    type: 'spin' | 'pop' | 'heart' | 'cart' = 'pop'
  ) => {
    fireIconAnimation(el, type);
  }, []);

  return { burst, iconAnim, fireParticleBurst, fireRipple, fireIconAnimation };
}
