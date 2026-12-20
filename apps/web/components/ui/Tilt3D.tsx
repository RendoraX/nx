// components/ui/Tilt3D.tsx
// Lightweight CSS 3D tilt on mouse move — no library.
'use client';

import React, { useRef, useCallback } from 'react';

interface Tilt3DProps {
  children: React.ReactNode;
  className?: string;
  maxTilt?: number;   // degrees, default 8
  scale?: number;     // hover scale, default 1.03
}

export function Tilt3D({ children, className = '', maxTilt = 8, scale = 1.03 }: Tilt3DProps) {
  const ref = useRef<HTMLDivElement>(null);

  const onMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect  = el.getBoundingClientRect();
    const x     = (e.clientX - rect.left) / rect.width  - 0.5;   // -0.5 → +0.5
    const y     = (e.clientY - rect.top)  / rect.height - 0.5;
    const rotX  = -y * maxTilt;
    const rotY  =  x * maxTilt;
    el.style.transform = `perspective(700px) rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${scale}) translateZ(0)`;
    el.style.transition = 'transform 0.08s ease-out';
  }, [maxTilt, scale]);

  const onMouseLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.transform = 'perspective(700px) rotateX(0) rotateY(0) scale(1) translateZ(0)';
    el.style.transition = 'transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)';
  }, []);

  return (
    <div
      ref={ref}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      className={`tilt-card ${className}`}
      style={{ willChange: 'transform', transformStyle: 'preserve-3d' }}
    >
      {children}
    </div>
  );
}
