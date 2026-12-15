'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BangladeshMapBackdrop } from './BangladeshMapBackdrop';

export type MascotFocusMode = 'idle' | 'email' | 'password';

export function AuthMascotPanel({
  focusMode,
  passwordVisible,
  mode = 'login',
}: {
  focusMode: MascotFocusMode;
  passwordVisible: boolean;
  mode?: 'login' | 'register';
}) {
  const { t } = useAppPreferences();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [cursorOffset, setCursorOffset] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const [reducedMotion, setReducedMotion] = useState(false);

  const isPrivate = focusMode === 'password' || passwordVisible;

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (reducedMotion) {
      setCursorOffset({ dx: 0, dy: 0 });
      return;
    }

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;

    const updatePupils = () => {
      rafId = 0;
      const el = stageRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const rawDx = (latestX - cx) / 55;
      const rawDy = (latestY - cy) / 55;
      const dx = Math.max(-4.2, Math.min(4.2, rawDx));
      const dy = Math.max(-3.2, Math.min(3.2, rawDy));
      setCursorOffset({ dx: Number(dx.toFixed(2)), dy: Number(dy.toFixed(2)) });
    };

    const handleMove = (e: MouseEvent) => {
      latestX = e.clientX;
      latestY = e.clientY;
      if (rafId === 0) {
        rafId = window.requestAnimationFrame(updatePupils);
      }
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMove);
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [reducedMotion]);

  let pupilDx = cursorOffset.dx;
  let pupilDy = cursorOffset.dy;
  let bodyShiftX = 0;

  if (isPrivate) {
    pupilDx = -4.2;
    pupilDy = -2.3;
    bodyShiftX = -3;
  } else if (focusMode === 'email') {
    pupilDx = 4.2;
    pupilDy = 0.6;
    bodyShiftX = 4;
  }

  const captionKey = isPrivate
    ? "Don't worry, we're not looking!"
    : focusMode === 'email'
      ? mode === 'login'
        ? 'Checking your LocalFix account...'
        : 'Setting up your LocalFix profile...'
      : mode === 'login'
        ? 'Welcome back to LocalFix Dhaka!'
        : 'Join verified Dhaka homes & pros!';

  return (
    <aside className="relative overflow-hidden rounded-3xl border border-emerald-900/15 bg-gradient-to-br from-[#022C22] via-[#0B1120] to-[#064E3B] p-5 text-white shadow-xl sm:p-6">
      {/* Subtle Bangladesh Map Watermark */}
      <div className="pointer-events-none absolute -right-10 -top-6 h-56 w-56 opacity-45 sm:h-72 sm:w-72">
        <BangladeshMapBackdrop compact showBadge={false} className="h-full w-full" />
      </div>

      <div className="relative z-10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-white/10 px-3 py-1 text-[11px] font-extrabold text-emerald-200 backdrop-blur-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            <span>{t('3-Step Verified · Dhaka Live')}</span>
          </span>
          <span className="live-radar-ping inline-flex h-2.5 w-2.5 rounded-full bg-[#F42A41] text-[#F42A41]" />
        </div>

        {/* Expressive Interactive 4-Mascot Stage */}
        <div
          ref={stageRef}
          className="liquid-glass relative overflow-hidden rounded-2xl border-white/15 bg-white/[0.06] px-3 pt-4 pb-2"
        >
          <svg
            viewBox="0 0 360 198"
            className="mx-auto h-36 w-full max-w-[340px] sm:h-44 lg:h-48"
            role="img"
            aria-label={t(captionKey)}
          >
            {/* Floor shadow */}
            <ellipse cx="180" cy="186" rx="142" ry="8" fill="#020617" fillOpacity="0.45" />

            <g
              style={{
                transform: `translateX(${bodyShiftX}px)`,
                transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {/* 1. Tall Bottle Green Companion */}
              <g className="mascot-breathe">
                <rect
                  x="34"
                  y="24"
                  width="82"
                  height="160"
                  rx="26"
                  fill="#006A4E"
                  stroke="#34D399"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />
                <rect x="44" y="34" width="16" height="58" rx="8" fill="white" fillOpacity="0.12" />
                {/* Eyes */}
                <circle cx="62" cy="70" r="10.5" fill="white" />
                <circle cx="89" cy="70" r="10.5" fill="white" />
                <circle cx={62 + pupilDx} cy={70 + pupilDy} r="4.6" fill="#0B1120" />
                <circle cx={89 + pupilDx} cy={70 + pupilDy} r="4.6" fill="#0B1120" />
                <circle cx={63.5 + pupilDx} cy={68.5 + pupilDy} r="1.5" fill="white" />
                <circle cx={90.5 + pupilDx} cy={68.5 + pupilDy} r="1.5" fill="white" />
                {/* Smile / Privacy blush */}
                {isPrivate ? (
                  <ellipse cx="75.5" cy="90" rx="6" ry="3.5" fill="#FDE68A" fillOpacity="0.8" />
                ) : (
                  <path
                    d="M65 90 Q75.5 98 86 90"
                    stroke="white"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    fill="none"
                  />
                )}
              </g>

              {/* 2. Friendly Crimson Semicircle / Arch */}
              <g className="mascot-breathe" style={{ animationDelay: '0.4s' }}>
                <path
                  d="M104 184 V126 C104 94 128 72 158 72 C188 72 212 94 212 126 V184 Z"
                  fill="#F42A41"
                  stroke="#FDA4AF"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                />
                <circle cx="144" cy="116" r="10" fill="white" />
                <circle cx="172" cy="116" r="10" fill="white" />
                <circle cx={144 + pupilDx} cy={116 + pupilDy} r="4.4" fill="#0B1120" />
                <circle cx={172 + pupilDx} cy={116 + pupilDy} r="4.4" fill="#0B1120" />
                <circle cx={145.5 + pupilDx} cy={114.5 + pupilDy} r="1.4" fill="white" />
                <circle cx={173.5 + pupilDx} cy={114.5 + pupilDy} r="1.4" fill="white" />
                {isPrivate ? (
                  <path
                    d="M152 136 Q158 133 164 136"
                    stroke="white"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    fill="none"
                  />
                ) : (
                  <path
                    d="M148 134 Q158 143 168 134"
                    stroke="white"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    fill="none"
                  />
                )}
              </g>

              {/* 3. Warm Gold Rounded Pill */}
              <g className="mascot-breathe" style={{ animationDelay: '0.8s' }}>
                <rect
                  x="196"
                  y="54"
                  width="74"
                  height="130"
                  rx="37"
                  fill="#D97706"
                  stroke="#FDE68A"
                  strokeOpacity="0.5"
                  strokeWidth="2"
                />
                <circle cx="221" cy="96" r="9.5" fill="white" />
                <circle cx="246" cy="96" r="9.5" fill="white" />
                <circle cx={221 + pupilDx} cy={96 + pupilDy} r="4.2" fill="#0B1120" />
                <circle cx={246 + pupilDx} cy={96 + pupilDy} r="4.2" fill="#0B1120" />
                <circle cx={222.2 + pupilDx} cy={94.6 + pupilDy} r="1.3" fill="white" />
                <circle cx={247.2 + pupilDx} cy={94.6 + pupilDy} r="1.3" fill="white" />
                <path
                  d={isPrivate ? 'M228 116 H239' : 'M224 114 Q233.5 122 243 114'}
                  stroke="white"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>

              {/* 4. Deep Slate Compact Companion */}
              <g className="mascot-breathe" style={{ animationDelay: '1.1s' }}>
                <rect
                  x="258"
                  y="102"
                  width="68"
                  height="82"
                  rx="24"
                  fill="#1E293B"
                  stroke="#94A3B8"
                  strokeOpacity="0.55"
                  strokeWidth="2"
                />
                <circle cx="281" cy="132" r="8.8" fill="white" />
                <circle cx="304" cy="132" r="8.8" fill="white" />
                <circle cx={281 + pupilDx} cy={132 + pupilDy} r="4" fill="#0B1120" />
                <circle cx={304 + pupilDx} cy={132 + pupilDy} r="4" fill="#0B1120" />
                <path
                  d={isPrivate ? 'M287 148 Q292 145 298 148' : 'M284 147 Q292.5 153 301 147'}
                  stroke="#34D399"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            </g>
          </svg>
        </div>

        {/* Dynamic Bilingual Reaction Caption */}
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-extrabold transition-colors ${
            isPrivate
              ? 'border-amber-400/40 bg-amber-400/15 text-amber-100'
              : 'border-emerald-400/25 bg-white/10 text-emerald-100'
          }`}
        >
          <span>
            {isPrivate ? '🙈 ' : focusMode === 'email' ? '👀 ' : '✨ '}
            {t(captionKey)}
          </span>
        </div>

        <div className="hidden space-y-1 text-xs text-slate-300 lg:block">
          <div className="font-bold text-white">{t('Why households trust LocalFix')}</div>
          <p className="leading-relaxed opacity-90">
            {t('Verified Dhaka technicians, upfront BDT pricing, and 4-digit Job Start PIN security.')}
          </p>
        </div>
      </div>
    </aside>
  );
}
