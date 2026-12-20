// components/ui/HeroModel3D.tsx
// Pure CSS 3D rotating Ayurvedic herb bowl — no WebGL, no Three.js.
// Performance: ~0 JS at runtime, all CSS transforms.
'use client';

import React from 'react';

export function HeroModel3D() {
  return (
    <div
      className="relative w-full flex items-center justify-center select-none"
      style={{ height: '480px', perspective: '900px' }}
      aria-hidden
    >
      {/* ── Outer ambient glow ── */}
      <div
        className="absolute rounded-full"
        style={{
          width: '340px', height: '340px',
          background: 'radial-gradient(circle, rgba(214,154,56,0.18) 0%, rgba(36,75,53,0.10) 50%, transparent 70%)',
          filter: 'blur(40px)',
          animation: 'float 6s ease-in-out infinite',
        }}
      />

      {/* ── Main 3D scene ── */}
      <div
        style={{
          transformStyle: 'preserve-3d',
          animation: 'sceneSpin 18s linear infinite',
          position: 'relative',
          width: '240px',
          height: '240px',
        }}
      >
        {/* ════════ BOWL BASE ════════ */}
        <div style={{
          position: 'absolute',
          bottom: '30px',
          left: '50%',
          transform: 'translateX(-50%) rotateX(70deg) translateZ(-20px)',
          width: '200px',
          height: '100px',
          background: 'linear-gradient(180deg, #8B5E3C 0%, #6B4428 50%, #4A2E1A 100%)',
          borderRadius: '50% 50% 60% 60% / 30% 30% 60% 60%',
          boxShadow: '0 20px 60px rgba(0,0,0,0.5), inset 0 -8px 20px rgba(0,0,0,0.3), inset 0 2px 8px rgba(255,200,100,0.15)',
          border: '1px solid rgba(200,140,60,0.30)',
        }} />

        {/* Bowl inner (top opening) */}
        <div style={{
          position: 'absolute',
          bottom: '70px',
          left: '50%',
          transform: 'translateX(-50%) rotateX(70deg)',
          width: '160px',
          height: '70px',
          background: 'radial-gradient(ellipse, #3D2010 30%, #2A1508 70%, #1A0C04 100%)',
          borderRadius: '50%',
          boxShadow: 'inset 0 8px 24px rgba(0,0,0,0.6)',
        }} />

        {/* ════════ HERBS mound in bowl ════════ */}
        {/* Green herb pile */}
        <div style={{
          position: 'absolute',
          bottom: '82px',
          left: '50%',
          transform: 'translateX(-50%) rotateX(70deg)',
          width: '130px',
          height: '55px',
          background: 'radial-gradient(ellipse, #4A7A3A 0%, #2D5E1E 50%, #1E4012 80%)',
          borderRadius: '50%',
          boxShadow: '0 -8px 20px rgba(74,122,58,0.4)',
        }} />

        {/* Saffron powder accent */}
        <div style={{
          position: 'absolute',
          bottom: '96px',
          left: '50%',
          transform: 'translateX(-50%) rotateX(70deg)',
          width: '80px',
          height: '30px',
          background: 'radial-gradient(ellipse, #E8B84B 0%, #D69A38 50%, #C8882A 80%)',
          borderRadius: '50%',
          opacity: 0.85,
          boxShadow: '0 -4px 16px rgba(214,154,56,0.5)',
        }} />

        {/* ════════ FLOATING LEAVES ════════ */}
        {[
          { r: 85, angle: 0,   dur: '5s', delay: '0s',   size: 32, color: '#3D7A2A' },
          { r: 90, angle: 72,  dur: '7s', delay: '1s',   size: 26, color: '#4A8A32' },
          { r: 80, angle: 144, dur: '6s', delay: '0.5s', size: 30, color: '#2D6020' },
          { r: 88, angle: 216, dur: '8s', delay: '1.5s', size: 24, color: '#3D7A2A' },
          { r: 82, angle: 288, dur: '5.5s',delay:'2s',   size: 28, color: '#5A9A3A' },
        ].map((leaf, i) => {
          const x = Math.cos((leaf.angle * Math.PI) / 180) * leaf.r;
          const y = Math.sin((leaf.angle * Math.PI) / 180) * leaf.r * 0.35;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: `calc(50% + ${x}px)`,
                top:  `calc(50% + ${y - 20}px)`,
                width: `${leaf.size}px`,
                height: `${leaf.size * 1.6}px`,
                background: `radial-gradient(ellipse at 30% 30%, ${leaf.color}dd, ${leaf.color}88)`,
                borderRadius: '50% 50% 50% 0 / 60% 60% 40% 40%',
                transform: `rotate(${leaf.angle + 45}deg)`,
                boxShadow: `0 2px 12px ${leaf.color}66, inset 0 1px 3px rgba(255,255,255,0.15)`,
                animation: `leafFloat ${leaf.dur} ease-in-out ${leaf.delay} infinite alternate`,
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            />
          );
        })}

        {/* ════════ GOLD PARTICLES ════════ */}
        {[
          { x: 60,  y: -80, s: 5, dur: '4s', delay: '0s' },
          { x: -70, y: -60, s: 4, dur: '5s', delay: '0.7s' },
          { x: 40,  y: -100,s: 3, dur: '6s', delay: '1.2s' },
          { x: -50, y: -90, s: 6, dur: '4.5s',delay:'0.4s' },
          { x: 90,  y: -50, s: 3, dur: '7s', delay: '1.8s' },
          { x: -30, y: -110,s: 4, dur: '5.5s',delay:'0.9s' },
          { x: 70,  y: -130,s: 3, dur: '6.5s',delay:'1.5s' },
          { x: -80, y: -40, s: 5, dur: '4.8s',delay:'2.1s' },
        ].map((p, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left:  `calc(50% + ${p.x}px)`,
              top:   `calc(50% + ${p.y}px)`,
              width:  `${p.s}px`,
              height: `${p.s}px`,
              borderRadius: '50%',
              background: 'radial-gradient(circle, #E8B84B, #D69A38)',
              boxShadow: '0 0 8px rgba(214,154,56,0.8)',
              animation: `particleFloat ${p.dur} ease-in-out ${p.delay} infinite alternate`,
            }}
          />
        ))}

        {/* ════════ ROTATING RING ════════ */}
        <div style={{
          position: 'absolute',
          left: '50%',
          top:  '50%',
          transform: 'translate(-50%, -50%) rotateX(75deg)',
          width:  '220px',
          height: '220px',
          borderRadius: '50%',
          border: '1.5px dashed rgba(214,154,56,0.35)',
          animation: 'ringRotate 12s linear infinite',
        }} />
        <div style={{
          position: 'absolute',
          left: '50%',
          top:  '50%',
          transform: 'translate(-50%, -50%) rotateX(75deg)',
          width:  '260px',
          height: '260px',
          borderRadius: '50%',
          border: '1px dashed rgba(85,122,70,0.25)',
          animation: 'ringRotate 20s linear infinite reverse',
        }} />

        {/* ════════ SPARKLE DOTS on ring ════════ */}
        {[0, 60, 120, 180, 240, 300].map((deg, i) => {
          const rx = Math.cos((deg * Math.PI) / 180) * 110;
          const ry = Math.sin((deg * Math.PI) / 180) * 38;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left:  `calc(50% + ${rx}px - 3px)`,
                top:   `calc(50% + ${ry}px - 3px)`,
                width:  '6px',
                height: '6px',
                borderRadius: '50%',
                background: i % 2 === 0 ? '#D69A38' : '#557A46',
                boxShadow: `0 0 6px ${i % 2 === 0 ? 'rgba(214,154,56,0.7)' : 'rgba(85,122,70,0.7)'}`,
                animation: `glowPulse ${2 + i * 0.3}s ease-in-out infinite`,
              }}
            />
          );
        })}
      </div>

      {/* ── Floor shadow ── */}
      <div
        style={{
          position: 'absolute',
          bottom: '30px',
          left:   '50%',
          transform: 'translateX(-50%)',
          width:  '200px',
          height: '20px',
          background: 'radial-gradient(ellipse, rgba(0,0,0,0.30) 0%, transparent 70%)',
          borderRadius: '50%',
          filter: 'blur(8px)',
          animation: 'shadowPulse 6s ease-in-out infinite',
        }}
      />

      {/* ── Floating label tags ── */}
      {[
        { label: 'Wild Herbs',   x: -145, y: -60,  delay: '0s',   bg: 'rgba(36,75,53,0.85)' },
        { label: 'Cold Pressed', x: 110,  y: -40,  delay: '0.5s', bg: 'rgba(214,154,56,0.85)' },
        { label: 'AYUSH Grade',  x: -120, y: 50,   delay: '1s',   bg: 'rgba(85,122,70,0.85)' },
      ].map(({ label, x, y, delay, bg }) => (
        <div
          key={label}
          style={{
            position: 'absolute',
            left:   `calc(50% + ${x}px)`,
            top:    `calc(50% + ${y}px)`,
            padding: '5px 12px',
            borderRadius: '99px',
            background: bg,
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(255,255,255,0.20)',
            color: '#F8F5EC',
            fontSize: '9px',
            fontWeight: '700',
            letterSpacing: '0.15em',
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
            animation: `tagFloat 5s ease-in-out ${delay} infinite alternate`,
          }}
        >
          {label}
        </div>
      ))}

      {/* ── Keyframes injected inline ── */}
      <style>{`
        @keyframes sceneSpin {
          from { transform: rotateY(0deg); }
          to   { transform: rotateY(360deg); }
        }
        @keyframes leafFloat {
          from { transform: rotate(var(--r,45deg)) translateY(0px) scale(1); }
          to   { transform: rotate(var(--r,45deg)) translateY(-14px) scale(1.08); }
        }
        @keyframes particleFloat {
          from { transform: translateY(0px) scale(1); opacity: 0.7; }
          to   { transform: translateY(-18px) scale(1.3); opacity: 1; }
        }
        @keyframes tagFloat {
          from { transform: translateY(0px); }
          to   { transform: translateY(-10px); }
        }
        @keyframes shadowPulse {
          0%, 100% { transform: translateX(-50%) scaleX(1); opacity: 0.4; }
          50%       { transform: translateX(-50%) scaleX(0.75); opacity: 0.2; }
        }
      `}</style>
    </div>
  );
}
