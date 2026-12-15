'use client';

import React, { useId } from 'react';
import { useAppPreferences } from './AppProviders';

export function BangladeshMapBackdrop({
  compact = false,
  className = '',
  showBadge = true,
}: {
  compact?: boolean;
  className?: string;
  showBadge?: boolean;
}) {
  const { t } = useAppPreferences();
  const patternId = useId();

  return (
    <div
      className={`pointer-events-none relative select-none overflow-hidden ${className}`}
      aria-hidden={!showBadge}
    >
      {/* Minimalist Bangladesh Map Silhouette + Dot-Grid SVG */}
      <svg
        viewBox="0 0 320 400"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full text-emerald-400 dark:text-emerald-300"
      >
        <defs>
          <pattern id={patternId} width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1.1" fill="currentColor" opacity="0.22" />
          </pattern>
        </defs>

        {/* Subtle Stylized Silhouette of Bangladesh */}
        <path
          d="M96 24 L118 28 L128 46 L156 54 L178 48 L194 74 L224 88 L266 84 L294 96 L282 122 L254 134 L240 166 L246 196 L232 222 L248 258 L272 288 L286 342 L298 378 L282 384 L268 346 L252 308 L234 276 L216 258 L206 286 L186 302 L166 296 L154 316 L132 304 L112 314 L92 302 L86 266 L96 232 L78 198 L66 174 L84 148 L70 116 L60 88 L82 60 Z"
          fill={`url(#${patternId})`}
          stroke="currentColor"
          strokeWidth="2"
          strokeOpacity="0.26"
          strokeLinejoin="round"
        />

        {/* River Delta Contour Hints */}
        <path
          d="M114 114 Q158 158 176 194 T202 274"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="4 4"
          strokeOpacity="0.18"
        />
        <path
          d="M236 108 Q206 144 176 194"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="3 4"
          strokeOpacity="0.15"
        />

        {/* Secondary Divisional Nodes */}
        <circle cx="242" cy="112" r="3" fill="currentColor" fillOpacity="0.35" />
        <circle cx="256" cy="264" r="3" fill="currentColor" fillOpacity="0.35" />
        <circle cx="110" cy="238" r="2.8" fill="currentColor" fillOpacity="0.3" />
        <circle cx="118" cy="74" r="2.8" fill="currentColor" fillOpacity="0.3" />
      </svg>

      {/* Glowing Animated Dhaka Live Radar Pin */}
      <div
        className="absolute flex items-center justify-center"
        style={{ left: '54%', top: '47%', transform: 'translate(-50%, -50%)' }}
      >
        <span className="live-radar-ping relative inline-flex h-4 w-4 items-center justify-center rounded-full text-emerald-400">
          <span className="h-3 w-3 rounded-full bg-[#F42A41] ring-2 ring-white/90 shadow-[0_0_16px_rgba(244,42,65,0.85)]" />
        </span>
      </div>

      {/* Floating Dhaka Live Glass Badge */}
      {showBadge && (
        <div
          className={`liquid-glass absolute inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-extrabold text-slate-900 dark:text-white ${
            compact ? 'bottom-3 right-3' : 'bottom-4 right-4 sm:bottom-5 sm:right-5'
          }`}
        >
          <span className="live-radar-ping inline-flex h-2 w-2 rounded-full bg-[#F42A41] text-[#F42A41]" />
          <span>{t('Dhaka Live · 24+ Verified Pros')}</span>
        </div>
      )}
    </div>
  );
}
