// components/ui/AnimatedBackground.tsx
// Globally-mounted morphing blob background — renders behind everything.
// Pure CSS animations, no heavy library. < 2KB runtime weight.
'use client';

import React from 'react';

interface Props {
  /** dark = deep green hero sections; light = ivory page sections */
  variant?: 'dark' | 'light';
  className?: string;
}

export function AnimatedBackground({ variant = 'light', className = '' }: Props) {
  const isDark = variant === 'dark';

  return (
    <div
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none ${className}`}
      aria-hidden
    >
      {/* ── Blob 1: large green anchor ── */}
      <div
        className="blob blob-green-1"
        style={{
          width: '55vmax',
          height: '55vmax',
          top: '-15%',
          left: '-10%',
          opacity: isDark ? 0.45 : 0.18,
        }}
      />

      {/* ── Blob 2: mid herbal green ── */}
      <div
        className="blob blob-green-2"
        style={{
          width: '40vmax',
          height: '40vmax',
          bottom: '-10%',
          right: '-8%',
          opacity: isDark ? 0.40 : 0.14,
        }}
      />

      {/* ── Blob 3: saffron accent, top-right ── */}
      <div
        className="blob blob-saffron-1"
        style={{
          width: '30vmax',
          height: '30vmax',
          top: '5%',
          right: '10%',
          opacity: isDark ? 0.35 : 0.22,
        }}
      />

      {/* ── Blob 4: saffron accent, bottom-left ── */}
      <div
        className="blob blob-saffron-2"
        style={{
          width: '22vmax',
          height: '22vmax',
          bottom: '10%',
          left: '15%',
          opacity: isDark ? 0.25 : 0.16,
        }}
      />

      {/* ── Blob 5: ivory soft centre fill (light only) ── */}
      {!isDark && (
        <div
          className="blob blob-ivory"
          style={{
            width: '35vmax',
            height: '35vmax',
            top: '30%',
            left: '30%',
            transform: 'translate(-50%, -50%)',
            opacity: 0.35,
          }}
        />
      )}

      {/* ── Drifting particles ── */}
      {[
        { cls: 'particle-saffron', style: { left: '20%', top: '70%', '--dur': '14s', '--tx': '60px', '--ty': '-140px' } },
        { cls: 'particle-saffron', style: { left: '55%', top: '80%', '--dur': '11s', '--tx': '-40px', '--ty': '-100px', animationDelay: '3s' } },
        { cls: 'particle-saffron', style: { left: '80%', top: '60%', '--dur': '17s', '--tx': '-80px', '--ty': '-120px', animationDelay: '6s' } },
        { cls: 'particle-green',   style: { left: '10%', top: '40%', '--dur': '19s', '--tx': '50px',  '--ty': '-90px',  animationDelay: '1s' } },
        { cls: 'particle-green',   style: { left: '70%', top: '30%', '--dur': '13s', '--tx': '-30px', '--ty': '-110px', animationDelay: '4s' } },
        { cls: 'particle-green',   style: { left: '40%', top: '90%', '--dur': '15s', '--tx': '70px',  '--ty': '-130px', animationDelay: '7s' } },
      ].map((p, i) => (
        <div
          key={i}
          className={`particle ${p.cls}`}
          style={p.style as React.CSSProperties}
        />
      ))}

      {/* ── Rotating dot rings (decorative depth) ── */}
      <div
        className="dot-ring"
        style={{
          width: '400px',
          height: '400px',
          top: '50%',
          right: '-80px',
          marginTop: '-200px',
          '--dur': '45s',
          opacity: isDark ? 0.30 : 0.18,
        } as React.CSSProperties}
      />
      <div
        className="dot-ring"
        style={{
          width: '240px',
          height: '240px',
          bottom: '15%',
          left: '-40px',
          '--dur': '28s',
          animationDirection: 'reverse',
          opacity: isDark ? 0.25 : 0.14,
        } as React.CSSProperties}
      />

      {/* ── Grid texture overlay ── */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: 'linear-gradient(rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.18) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          opacity: isDark ? 0.045 : 0.025,
        }}
      />
    </div>
  );
}
