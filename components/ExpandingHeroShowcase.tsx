'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { CategorySummary } from './LandingView';

interface SpotlightItem {
  key: string;
  titleKey: string;
  categoryMatch: string;
  fallbackCatId: number;
  areaKey: string;
  price: number;
  gradientClass: string;
  badgeTextKey: string;
  illustration: React.ReactNode;
}

const SPOTLIGHTS: SpotlightItem[] = [
  {
    key: 'ac-gulshan',
    titleKey: 'AC Repair',
    categoryMatch: 'ac repair',
    fallbackCatId: 3,
    areaKey: 'Gulshan',
    price: 750,
    gradientClass: 'from-[#064E3B] via-[#0F766E] to-[#0891B2]',
    badgeTextKey: 'Split & Window AC',
    illustration: (
      <svg viewBox="0 0 120 80" className="h-20 w-28 opacity-90" fill="none">
        <rect x="10" y="14" width="100" height="36" rx="10" fill="white" fillOpacity="0.18" stroke="white" strokeOpacity="0.5" strokeWidth="2" />
        <line x1="24" y1="38" x2="96" y2="38" stroke="white" strokeOpacity="0.7" strokeWidth="2" strokeLinecap="round" />
        <circle cx="90" cy="26" r="3" fill="#34D399" />
        <path d="M32 58 Q36 66 32 72 M60 58 Q64 66 60 72 M88 58 Q92 66 88 72" stroke="#A5F3FC" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    key: 'plumbing-dhanmondi',
    titleKey: 'Plumbing',
    categoryMatch: 'plumbing',
    fallbackCatId: 2,
    areaKey: 'Dhanmondi',
    price: 480,
    gradientClass: 'from-[#022C22] via-[#006A4E] to-[#059669]',
    badgeTextKey: 'Pipe, Tap & Drain',
    illustration: (
      <svg viewBox="0 0 120 80" className="h-20 w-28 opacity-90" fill="none">
        <path d="M22 46 H70 C82 46 88 38 88 26 V16" stroke="white" strokeOpacity="0.75" strokeWidth="8" strokeLinecap="round" />
        <circle cx="88" cy="18" r="10" fill="white" fillOpacity="0.22" stroke="white" strokeOpacity="0.7" strokeWidth="2" />
        <path d="M26 58 C26 58 18 68 26 74 C34 68 26 58 26 58 Z" fill="#6EE7B7" />
      </svg>
    ),
  },
  {
    key: 'electrical-uttara',
    titleKey: 'Electrical',
    categoryMatch: 'electrical',
    fallbackCatId: 1,
    areaKey: 'Uttara',
    price: 400,
    gradientClass: 'from-[#78350F] via-[#B45309] to-[#D97706]',
    badgeTextKey: 'Wiring & Switchboard',
    illustration: (
      <svg viewBox="0 0 120 80" className="h-20 w-28 opacity-90" fill="none">
        <circle cx="60" cy="40" r="28" fill="white" fillOpacity="0.16" stroke="white" strokeOpacity="0.45" strokeWidth="2" />
        <path d="M64 18 L46 42 H60 L54 62 L76 36 H61 Z" fill="#FDE68A" stroke="white" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    key: 'painting-mirpur',
    titleKey: 'Painting',
    categoryMatch: 'painting',
    fallbackCatId: 6,
    areaKey: 'Mirpur',
    price: 2500,
    gradientClass: 'from-[#881337] via-[#BE123C] to-[#F42A41]',
    badgeTextKey: 'Room & Wall Coat',
    illustration: (
      <svg viewBox="0 0 120 80" className="h-20 w-28 opacity-90" fill="none">
        <rect x="26" y="16" width="54" height="22" rx="6" fill="white" fillOpacity="0.25" stroke="white" strokeWidth="2" />
        <path d="M80 27 H92 V42 L60 50 V66" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="53" y="56" width="14" height="16" rx="4" fill="#FDA4AF" />
      </svg>
    ),
  },
  {
    key: 'carpentry-banani',
    titleKey: 'Carpentry',
    categoryMatch: 'carpentry',
    fallbackCatId: 7,
    areaKey: 'Banani',
    price: 800,
    gradientClass: 'from-[#1E293B] via-[#334155] to-[#0F766E]',
    badgeTextKey: 'Furniture & Door Fix',
    illustration: (
      <svg viewBox="0 0 120 80" className="h-20 w-28 opacity-90" fill="none">
        <rect x="24" y="22" width="58" height="14" rx="4" fill="white" fillOpacity="0.24" stroke="white" strokeWidth="2" />
        <path d="M53 36 V68 M34 52 H72" stroke="#99F6E4" strokeWidth="4" strokeLinecap="round" />
        <circle cx="88" cy="29" r="5" fill="#F42A41" stroke="white" strokeWidth="1.5" />
      </svg>
    ),
  },
];

export function ExpandingHeroShowcase({
  categories,
}: {
  categories: CategorySummary[];
}) {
  const { t } = useAppPreferences();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (paused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SPOTLIGHTS.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [paused, reducedMotion]);

  const resolveCategoryId = (item: SpotlightItem) => {
    const found = categories.find(
      (c) => c.name.trim().toLowerCase() === item.categoryMatch
    );
    return found ? found.id : item.fallbackCatId;
  };

  return (
    <div
      className="space-y-2.5"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="flex items-center justify-between px-1 text-xs font-bold text-emerald-200">
        <span>⚡ {t('Dhaka Service Spotlights')}</span>
        <span className="text-[11px] font-semibold text-white/75">
          {t('Tap any card to explore')}
        </span>
      </div>

      <div className="flex flex-col gap-2.5 md:h-[270px] md:flex-row">
        {SPOTLIGHTS.map((item, idx) => {
          const isActive = idx === activeIndex;
          const catId = resolveCategoryId(item);

          return (
            <div
              key={item.key}
              role="button"
              tabIndex={0}
              aria-expanded={isActive}
              onClick={() => setActiveIndex(idx)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveIndex(idx);
                }
              }}
              className={`relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-br p-4 text-white transition-all duration-500 ease-out focus:outline-none focus:ring-2 focus:ring-emerald-300 ${item.gradientClass} ${
                isActive
                  ? 'min-h-[168px] shadow-xl ring-1 ring-white/30 md:flex-[3.2]'
                  : 'min-h-[58px] opacity-85 hover:opacity-100 md:flex-1'
              }`}
            >
              {/* Top Row */}
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-bold text-white backdrop-blur-xs">
                  <MapPin className="h-3 w-3 text-[#F42A41]" />
                  <span>{t(item.areaKey)}</span>
                </span>
                {isActive && (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-100">
                    {t('From')} ৳{item.price}
                  </span>
                )}
              </div>

              {/* Expanded Body */}
              {isActive ? (
                <div className="mt-3 flex items-end justify-between gap-3">
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                      {t(item.badgeTextKey)}
                    </p>
                    <h3 className="text-xl font-extrabold leading-tight sm:text-2xl">
                      {t(item.titleKey)} · {t(item.areaKey)}
                    </h3>
                    <Link
                      href={`/book?category=${catId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="btn-specular inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#006A4E] shadow-md hover:bg-emerald-50"
                    >
                      <span>{t('Book Now')}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>

                  <div className="hidden shrink-0 sm:block" aria-hidden="true">
                    {item.illustration}
                  </div>
                </div>
              ) : (
                <div className="mt-1.5 flex items-center justify-between md:mt-auto">
                  <span className="truncate text-sm font-extrabold">{t(item.titleKey)}</span>
                  <span className="text-xs font-bold text-white/80 md:hidden">৳{item.price}</span>
                </div>
              )}

              {/* Animated Bottom Progress Bar on Active Card */}
              {isActive && (
                <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/20">
                  <div
                    key={`${item.key}-${activeIndex}`}
                    className="hero-progress-bar h-full w-full rounded-full bg-gradient-to-r from-emerald-300 via-white to-[#F42A41]"
                    style={{
                      animationPlayState: paused || reducedMotion ? 'paused' : 'running',
                    }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
