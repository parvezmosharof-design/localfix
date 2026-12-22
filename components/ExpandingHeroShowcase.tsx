'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BangladeshMapBackdrop } from './BangladeshMapBackdrop';
import type { CategorySummary } from './LandingView';

interface HeroSlideSpec {
  id: string;
  eyebrowEn: string;
  eyebrowBn: string;
  areaKey: string;
  headlineLine1Key: string;
  headlineLine2Key: string;
  deckTitleKey: string;
  descKey: string;
  categoryMatch: string;
  fallbackCatId: number;
  fallbackPrice: number;
  fallbackPros: number;
  bgGradient: string;
  accentHex: string;
  glowHex: string;
  sceneKind: 'ac' | 'plumbing' | 'electrical' | 'painting' | 'carpentry' | 'cleaning';
}

const HERO_SLIDES: HeroSlideSpec[] = [
  {
    id: 'ac-gulshan',
    eyebrowEn: 'Gulshan · Dhaka',
    eyebrowBn: 'গুলশান · ঢাকা',
    areaKey: 'Gulshan',
    headlineLine1Key: 'AC REPAIR',
    headlineLine2Key: 'COOLING PROS',
    deckTitleKey: 'AC Repair',
    descKey:
      'Master split & window AC servicing, coil wash, and leak-free gas refill across Gulshan & Banani.',
    categoryMatch: 'ac repair',
    fallbackCatId: 3,
    fallbackPrice: 750,
    fallbackPros: 7,
    bgGradient: 'from-[#031F1D] via-[#063A38] to-[#085E6B]',
    accentHex: '#22D3EE',
    glowHex: 'rgba(34, 211, 238, 0.28)',
    sceneKind: 'ac',
  },
  {
    id: 'plumbing-dhanmondi',
    eyebrowEn: 'Dhanmondi · Dhaka',
    eyebrowBn: 'ধানমন্ডি · ঢাকা',
    areaKey: 'Dhanmondi',
    headlineLine1Key: 'PLUMBING',
    headlineLine2Key: 'PIPE EXPERTS',
    deckTitleKey: 'Plumbing',
    descKey:
      'Same-hour leak repair, drain unblocking, and overhead water tank cleaning in Dhanmondi.',
    categoryMatch: 'plumbing',
    fallbackCatId: 2,
    fallbackPrice: 480,
    fallbackPros: 8,
    bgGradient: 'from-[#02221A] via-[#00523C] to-[#0E4D56]',
    accentHex: '#10B981',
    glowHex: 'rgba(16, 185, 129, 0.30)',
    sceneKind: 'plumbing',
  },
  {
    id: 'electrical-uttara',
    eyebrowEn: 'Uttara · Dhaka',
    eyebrowBn: 'উত্তরা · ঢাকা',
    areaKey: 'Uttara',
    headlineLine1Key: 'ELECTRICAL',
    headlineLine2Key: 'SAFE WIRING',
    deckTitleKey: 'Electrical',
    descKey:
      'Licensed breaker panel repair, ceiling fan setup, and inverter diagnostics across Uttara.',
    categoryMatch: 'electrical',
    fallbackCatId: 1,
    fallbackPrice: 400,
    fallbackPros: 8,
    bgGradient: 'from-[#0B1120] via-[#1E2336] to-[#6B3808]',
    accentHex: '#F59E0B',
    glowHex: 'rgba(245, 158, 11, 0.28)',
    sceneKind: 'electrical',
  },
  {
    id: 'painting-mirpur',
    eyebrowEn: 'Mirpur · Dhaka',
    eyebrowBn: 'মিরপুর · ঢাকা',
    areaKey: 'Mirpur',
    headlineLine1Key: 'HOME PAINTING',
    headlineLine2Key: 'FRESH WALLS',
    deckTitleKey: 'Painting',
    descKey:
      'Dust-free wall putty, damp sealing, and smooth interior colour coats across Mirpur.',
    categoryMatch: 'painting',
    fallbackCatId: 6,
    fallbackPrice: 2500,
    fallbackPros: 5,
    bgGradient: 'from-[#18121E] via-[#4D1226] to-[#8E172C]',
    accentHex: '#F42A41',
    glowHex: 'rgba(244, 42, 65, 0.32)',
    sceneKind: 'painting',
  },
  {
    id: 'carpentry-banani',
    eyebrowEn: 'Banani · Dhaka',
    eyebrowBn: 'বনানী · ঢাকা',
    areaKey: 'Banani',
    headlineLine1Key: 'CARPENTRY',
    headlineLine2Key: 'WOODCRAFT',
    deckTitleKey: 'Carpentry',
    descKey:
      'Precision door locks, wardrobe hinges, bed framing, and custom woodwork repair in Banani.',
    categoryMatch: 'carpentry',
    fallbackCatId: 7,
    fallbackPrice: 800,
    fallbackPros: 5,
    bgGradient: 'from-[#17120E] via-[#412817] to-[#694A1D]',
    accentHex: '#FBBF24',
    glowHex: 'rgba(217, 119, 6, 0.28)',
    sceneKind: 'carpentry',
  },
  {
    id: 'cleaning-mohammadpur',
    eyebrowEn: 'Mohammadpur · Dhaka',
    eyebrowBn: 'মোহাম্মদপুর · ঢাকা',
    areaKey: 'Mohammadpur',
    headlineLine1Key: 'DEEP CLEANING',
    headlineLine2Key: 'SPOTLESS HOME',
    deckTitleKey: 'Cleaning',
    descKey:
      'Background-checked crews for kitchen degreasing, bathroom sanitizing, and move-in deep clean.',
    categoryMatch: 'cleaning',
    fallbackCatId: 4,
    fallbackPrice: 900,
    fallbackPros: 6,
    bgGradient: 'from-[#02241E] via-[#065240] to-[#0C6A58]',
    accentHex: '#34D399',
    glowHex: 'rgba(52, 211, 153, 0.28)',
    sceneKind: 'cleaning',
  },
];

function ServiceBadgeIcon({ kind }: { kind: HeroSlideSpec['sceneKind'] }) {
  switch (kind) {
    case 'ac':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2v20M4.93 4.93l14.14 14.14M2 12h20M4.93 19.07L19.07 4.93" />
        </svg>
      );
    case 'plumbing':
      return <Wrench className="h-4 w-4" aria-hidden="true" />;
    case 'electrical':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
          <path d="M13 2L4 14h7l-1 8 10-12h-7l0-8z" />
        </svg>
      );
    case 'painting':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="14" height="6" rx="2" />
          <path d="M17 6h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-7v3" />
          <rect x="10" y="15" width="4" height="6" rx="1" />
        </svg>
      );
    case 'carpentry':
      return (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 6l-9 9 3 3 9-9" />
          <path d="M15 3l6 6-3 3-6-6z" />
        </svg>
      );
    case 'cleaning':
      return <Sparkles className="h-4 w-4" aria-hidden="true" />;
  }
}

function SlideSceneArtwork({
  slide,
  variant = 'hero',
}: {
  slide: HeroSlideSpec;
  variant?: 'hero' | 'card';
}) {
  const gradId = `sky-${variant}-${slide.id}`;

  if (variant === 'card') {
    return (
      <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${slide.bgGradient}`}>
        {/* Centered Atmospheric Glow for Narrow Portrait Card */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 34%, ${slide.glowHex}, transparent 66%)`,
          }}
        />

        <svg
          viewBox="0 0 320 420"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0.8" y2="1">
              <stop offset="0%" stopColor={slide.accentHex} stopOpacity="0.28" />
              <stop offset="100%" stopColor="#020617" stopOpacity="0.06" />
            </linearGradient>
          </defs>

          {/* Balanced Centered Halo Rings */}
          <circle cx="160" cy="148" r="96" fill={`url(#${gradId})`} />
          <circle
            cx="160"
            cy="148"
            r="68"
            stroke={slide.accentHex}
            strokeOpacity="0.32"
            strokeWidth="1.5"
            strokeDasharray="5 6"
            fill="none"
          />

          {/* Soft Centered Service Silhouette (low opacity so text stays razor sharp) */}
          {slide.sceneKind === 'ac' && (
            <g transform="translate(88 106)" opacity="0.32">
              <rect x="6" y="8" width="132" height="48" rx="12" fill="white" fillOpacity="0.25" stroke={slide.accentHex} strokeWidth="2.5" />
              <line x1="22" y1="40" x2="122" y2="40" stroke="white" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M40 68 Q46 84 40 98 M72 68 Q78 86 72 100 M104 68 Q110 84 104 98" stroke="#A5F3FC" strokeWidth="3" strokeLinecap="round" fill="none" />
            </g>
          )}
          {slide.sceneKind === 'plumbing' && (
            <g transform="translate(96 104)" opacity="0.32">
              <path d="M18 68 H84 C104 68 112 56 112 36 V14" stroke={slide.accentHex} strokeWidth="14" strokeLinecap="round" fill="none" />
              <circle cx="112" cy="14" r="14" fill="white" fillOpacity="0.3" stroke="#A7F3D0" strokeWidth="2" />
            </g>
          )}
          {slide.sceneKind === 'electrical' && (
            <g transform="translate(106 96)" opacity="0.34">
              <path d="M62 8 L28 56 H54 L44 100 L86 48 H58 Z" fill="#FDE68A" stroke={slide.accentHex} strokeWidth="2.5" strokeLinejoin="round" />
            </g>
          )}
          {slide.sceneKind === 'painting' && (
            <g transform="translate(96 102)" opacity="0.32">
              <rect x="14" y="10" width="84" height="32" rx="10" fill="white" fillOpacity="0.32" stroke="#FDA4AF" strokeWidth="2.5" />
              <path d="M98 26 H114 V54 L64 68 V96" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            </g>
          )}
          {slide.sceneKind === 'carpentry' && (
            <g transform="translate(92 102)" opacity="0.32">
              <rect x="18" y="16" width="100" height="24" rx="7" fill="white" fillOpacity="0.28" stroke="#FDE68A" strokeWidth="2.5" />
              <path d="M68 40 V106 M34 74 H102" stroke="#FBBF24" strokeWidth="8" strokeLinecap="round" />
            </g>
          )}
          {slide.sceneKind === 'cleaning' && (
            <g transform="translate(104 94)" opacity="0.34">
              <path d="M56 12 L68 46 L102 58 L68 70 L56 104 L44 70 L10 58 L44 46 Z" fill="#6EE7B7" stroke="#A7F3D0" strokeWidth="2.5" strokeLinejoin="round" />
            </g>
          )}

          {/* Subtle Bottom Dhaka Cityscape Silhouette */}
          <path
            d="M0 340 L0 302 L32 302 L32 276 L70 276 L70 310 L108 310 L108 262 L152 262 L152 298 L194 298 L194 252 L240 252 L240 294 L282 294 L282 272 L320 272 L320 420 L0 420 Z"
            fill="#020617"
            fillOpacity="0.48"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${slide.bgGradient}`}>
      {/* Atmospheric Radial Light Pool */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 72% 30%, ${slide.glowHex}, transparent 62%)`,
        }}
      />

      {/* Layered Dhaka Cityscape & Bespoke Service Scene SVG */}
      <svg
        viewBox="0 0 1200 640"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={slide.accentHex} stopOpacity="0.22" />
            <stop offset="100%" stopColor="#020617" stopOpacity="0.05" />
          </linearGradient>
        </defs>

        {/* Subtle geometric glow rings */}
        <circle cx="880" cy="210" r="240" fill={`url(#${gradId})`} />
        <circle
          cx="880"
          cy="210"
          r="155"
          stroke={slide.accentHex}
          strokeOpacity="0.2"
          strokeWidth="1.5"
          strokeDasharray="6 8"
          fill="none"
        />

        {/* Dhaka architectural skyline silhouette */}
        <path
          d="M0 540 L0 470 L45 470 L45 430 L96 430 L96 485 L140 485 L140 410 L210 410 L210 470 L265 470 L265 390 L330 390 L330 455 L395 455 L395 425 L455 425 L455 480 L540 480 L540 375 L620 375 L620 450 L685 450 L685 405 L760 405 L760 470 L830 470 L830 345 L915 345 L915 440 L985 440 L985 385 L1065 385 L1065 460 L1145 460 L1145 420 L1200 420 L1200 640 L0 640 Z"
          fill="#020617"
          fillOpacity="0.42"
        />
        <path
          d="M0 580 L80 580 L80 515 L170 515 L170 555 L260 555 L260 490 L350 490 L350 545 L460 545 L460 505 L560 505 L560 560 L690 560 L690 485 L790 485 L790 540 L910 540 L910 495 L1040 495 L1040 550 L1200 550 L1200 640 L0 640 Z"
          fill="#020617"
          fillOpacity="0.58"
        />

        {/* Scene-specific Vector Centerpiece */}
        {slide.sceneKind === 'ac' && (
          <g transform="translate(690 120)">
            <rect
              x="20"
              y="30"
              width="310"
              height="112"
              rx="22"
              fill="white"
              fillOpacity="0.12"
              stroke={slide.accentHex}
              strokeOpacity="0.65"
              strokeWidth="2.5"
            />
            <line x1="54" y1="108" x2="296" y2="108" stroke="white" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
            <circle cx="290" cy="64" r="6" fill={slide.accentHex} />
            <path
              d="M84 166 Q98 192 84 218 M175 166 Q189 196 175 224 M266 166 Q280 192 266 218"
              stroke="#A5F3FC"
              strokeOpacity="0.7"
              strokeWidth="4"
              strokeLinecap="round"
              fill="none"
            />
          </g>
        )}

        {slide.sceneKind === 'plumbing' && (
          <g transform="translate(700 105)">
            <path
              d="M40 165 H185 C225 165 245 145 245 105 V52"
              stroke={slide.accentHex}
              strokeOpacity="0.75"
              strokeWidth="22"
              strokeLinecap="round"
              fill="none"
            />
            <circle
              cx="245"
              cy="46"
              r="30"
              fill="white"
              fillOpacity="0.15"
              stroke="#A7F3D0"
              strokeWidth="3"
            />
            <path
              d="M52 212 C52 212 28 248 52 268 C76 248 52 212 52 212 Z"
              fill="#6EE7B7"
              fillOpacity="0.82"
            />
          </g>
        )}

        {slide.sceneKind === 'electrical' && (
          <g transform="translate(730 96)">
            <circle
              cx="145"
              cy="145"
              r="112"
              fill="white"
              fillOpacity="0.08"
              stroke={slide.accentHex}
              strokeOpacity="0.55"
              strokeWidth="2.5"
            />
            <path
              d="M160 55 L100 148 H148 L128 232 L198 128 H150 Z"
              fill="#FDE68A"
              stroke={slide.accentHex}
              strokeWidth="3"
              strokeLinejoin="round"
            />
          </g>
        )}

        {slide.sceneKind === 'painting' && (
          <g transform="translate(705 110)">
            <rect
              x="44"
              y="26"
              width="196"
              height="68"
              rx="18"
              fill="white"
              fillOpacity="0.18"
              stroke="#FDA4AF"
              strokeWidth="3"
            />
            <path
              d="M240 60 H276 V118 L156 146 V202"
              stroke="white"
              strokeOpacity="0.8"
              strokeWidth="8"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <rect x="136" y="198" width="40" height="58" rx="12" fill={slide.accentHex} fillOpacity="0.85" />
          </g>
        )}

        {slide.sceneKind === 'carpentry' && (
          <g transform="translate(705 115)">
            <rect
              x="46"
              y="40"
              width="210"
              height="46"
              rx="12"
              fill="white"
              fillOpacity="0.18"
              stroke="#FDE68A"
              strokeWidth="3"
            />
            <path
              d="M151 86 V225 M78 156 H224"
              stroke="#FBBF24"
              strokeOpacity="0.78"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <circle cx="286" cy="63" r="14" fill="#F42A41" stroke="white" strokeWidth="2.5" />
          </g>
        )}

        {slide.sceneKind === 'cleaning' && (
          <g transform="translate(715 100)">
            <path
              d="M150 32 L174 106 L248 130 L174 154 L150 228 L126 154 L52 130 L126 106 Z"
              fill="#6EE7B7"
              fillOpacity="0.3"
              stroke="#A7F3D0"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="265" cy="70" r="16" fill="white" fillOpacity="0.35" />
            <circle cx="62" cy="212" r="11" fill={slide.accentHex} fillOpacity="0.65" />
          </g>
        )}
      </svg>
    </div>
  );
}

interface MorphLayerState {
  slideIdx: number;
  mode: 'morph' | 'reverse';
  fromRect: { left: number; top: number; width: number; height: number };
  toSize: { width: number; height: number };
  expanded: boolean;
}

export function ExpandingHeroShowcase({
  categories,
}: {
  categories: CategorySummary[];
}) {
  const { lang, t } = useAppPreferences();

  const [order, setOrder] = useState<number[]>(() => HERO_SLIDES.map((_, i) => i));
  const [editorialSlideIdx, setEditorialSlideIdx] = useState<number>(0);
  const [cycleKey, setCycleKey] = useState<number>(0);
  const [transitionLayer, setTransitionLayer] = useState<MorphLayerState | null>(null);
  const [hiddenDeckSlot, setHiddenDeckSlot] = useState<number | null>(null);
  const [deckShiftX, setDeckShiftX] = useState<number>(0);

  const [paused, setPaused] = useState<boolean>(false);
  const [tabHidden, setTabHidden] = useState<boolean>(false);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const stageRef = useRef<HTMLElement | null>(null);
  const deckCardRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const isAnimatingRef = useRef<boolean>(false);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const clearScheduledAnimation = useCallback(() => {
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(mq.matches);
    syncMotion();
    mq.addEventListener('change', syncMotion);

    const handleVisibility = () => {
      setTabHidden(document.hidden);
    };
    setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mq.removeEventListener('change', syncMotion);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearScheduledAnimation();
    };
  }, [clearScheduledAnimation]);

  const categoryMetaMap = useMemo(() => {
    const map = new Map<string, CategorySummary>();
    for (const c of categories) {
      map.set(c.name.trim().toLowerCase(), c);
    }
    return map;
  }, [categories]);

  const resolveSlideMeta = useCallback(
    (slide: HeroSlideSpec) => {
      const cat = categoryMetaMap.get(slide.categoryMatch);
      return {
        categoryId: cat?.id ?? slide.fallbackCatId,
        providerCount: cat?.providerCount ?? slide.fallbackPros,
        minPrice: cat?.minPrice ?? slide.fallbackPrice,
      };
    },
    [categoryMetaMap]
  );

  const advanceToDeckSlot = useCallback(
    (targetSlot: number) => {
      if (isAnimatingRef.current) return;
      if (targetSlot < 1 || targetSlot >= HERO_SLIDES.length) return;

      const targetSlideIdx = order[targetSlot];
      if (targetSlideIdx === undefined) return;

      isAnimatingRef.current = true;

      if (reducedMotion) {
        setOrder((prev) => [...prev.slice(targetSlot), ...prev.slice(0, targetSlot)]);
        setEditorialSlideIdx(targetSlideIdx);
        setCycleKey((k) => k + 1);
        isAnimatingRef.current = false;
        return;
      }

      const stageEl = stageRef.current;
      const cardEl = deckCardRefs.current[targetSlot];
      if (!stageEl || !cardEl) {
        setOrder((prev) => [...prev.slice(targetSlot), ...prev.slice(0, targetSlot)]);
        setEditorialSlideIdx(targetSlideIdx);
        setCycleKey((k) => k + 1);
        isAnimatingRef.current = false;
        return;
      }

      const stageRect = stageEl.getBoundingClientRect();
      const cardRect = cardEl.getBoundingClientRect();
      const fromRect = {
        left: cardRect.left - stageRect.left,
        top: cardRect.top - stageRect.top,
        width: cardRect.width,
        height: cardRect.height,
      };

      const slot1El = deckCardRefs.current[1];
      const slot2El = deckCardRefs.current[2];
      let stride = cardRect.width + 12;
      if (slot1El && slot2El) {
        const diff = slot2El.getBoundingClientRect().left - slot1El.getBoundingClientRect().left;
        if (diff > 20) stride = diff;
      }

      clearScheduledAnimation();
      setHiddenDeckSlot(targetSlot);
      setDeckShiftX(targetSlot === 1 ? -stride : -(stride * 0.45));
      setTransitionLayer({
        slideIdx: targetSlideIdx,
        mode: 'morph',
        fromRect,
        toSize: { width: stageRect.width, height: stageRect.height },
        expanded: false,
      });

      raf1Ref.current = window.requestAnimationFrame(() => {
        raf2Ref.current = window.requestAnimationFrame(() => {
          setTransitionLayer((prev) => (prev ? { ...prev, expanded: true } : null));
          setEditorialSlideIdx(targetSlideIdx);
          setCycleKey((k) => k + 1);
        });
      });

      timerRef.current = window.setTimeout(() => {
        setOrder((prev) => [...prev.slice(targetSlot), ...prev.slice(0, targetSlot)]);
        setTransitionLayer(null);
        setHiddenDeckSlot(null);
        setDeckShiftX(0);
        isAnimatingRef.current = false;
      }, 810);
    },
    [clearScheduledAnimation, order, reducedMotion]
  );

  const handlePrev = useCallback(() => {
    if (isAnimatingRef.current) return;
    const prevSlideIdx = order[order.length - 1];
    if (prevSlideIdx === undefined) return;

    isAnimatingRef.current = true;

    if (reducedMotion) {
      setOrder((prev) => [prev[prev.length - 1], ...prev.slice(0, -1)]);
      setEditorialSlideIdx(prevSlideIdx);
      setCycleKey((k) => k + 1);
      isAnimatingRef.current = false;
      return;
    }

    const stageEl = stageRef.current;
    if (!stageEl) {
      setOrder((prev) => [prev[prev.length - 1], ...prev.slice(0, -1)]);
      setEditorialSlideIdx(prevSlideIdx);
      setCycleKey((k) => k + 1);
      isAnimatingRef.current = false;
      return;
    }

    const rect = stageEl.getBoundingClientRect();
    clearScheduledAnimation();
    setDeckShiftX(90);
    setTransitionLayer({
      slideIdx: prevSlideIdx,
      mode: 'reverse',
      fromRect: { left: 0, top: 0, width: rect.width, height: rect.height },
      toSize: { width: rect.width, height: rect.height },
      expanded: false,
    });

    raf1Ref.current = window.requestAnimationFrame(() => {
      raf2Ref.current = window.requestAnimationFrame(() => {
        setTransitionLayer((prev) => (prev ? { ...prev, expanded: true } : null));
        setEditorialSlideIdx(prevSlideIdx);
        setCycleKey((k) => k + 1);
      });
    });

    timerRef.current = window.setTimeout(() => {
      setOrder((prev) => [prev[prev.length - 1], ...prev.slice(0, -1)]);
      setTransitionLayer(null);
      setHiddenDeckSlot(null);
      setDeckShiftX(0);
      isAnimatingRef.current = false;
    }, 810);
  }, [clearScheduledAnimation, order, reducedMotion]);

  useEffect(() => {
    if (paused || tabHidden || reducedMotion) return;
    const intervalId = window.setInterval(() => {
      advanceToDeckSlot(1);
    }, 3800);
    return () => window.clearInterval(intervalId);
  }, [advanceToDeckSlot, paused, reducedMotion, tabHidden]);

  const backgroundSlide = HERO_SLIDES[order[0]] ?? HERO_SLIDES[0];
  const activeEditorial = HERO_SLIDES[editorialSlideIdx] ?? backgroundSlide;
  const activeMeta = resolveSlideMeta(activeEditorial);
  const deckSlots = [1, 2, 3, 4, 5] as const;

  const formattedNumber = String(editorialSlideIdx + 1).padStart(2, '0');
  const progressPercent = Math.round(((editorialSlideIdx + 1) / HERO_SLIDES.length) * 100);

  return (
    <section
      ref={stageRef}
      aria-label={t('Dhaka Service Spotlights')}
      className="relative min-h-[585px] w-full overflow-hidden rounded-3xl bg-[#041815] text-white shadow-2xl sm:min-h-[590px] lg:min-h-[600px]"
    >
      {/* Current Full-Bleed Background Artwork */}
      <div className="absolute inset-0">
        <SlideSceneArtwork slide={backgroundSlide} />
      </div>

      {/* Subtle Bangladesh Map & Dhaka Live Radar Watermark */}
      <div className="pointer-events-none absolute inset-y-0 right-1/4 z-[2] hidden w-[360px] items-center justify-center opacity-20 md:flex">
        <BangladeshMapBackdrop compact showBadge={false} className="h-[310px] w-[310px]" />
      </div>

      {/* Morphing Card-to-Background Transition Overlay */}
      {transitionLayer && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-10 overflow-hidden shadow-2xl"
          style={
            transitionLayer.mode === 'morph'
              ? {
                  left: transitionLayer.expanded ? '0px' : `${transitionLayer.fromRect.left}px`,
                  top: transitionLayer.expanded ? '0px' : `${transitionLayer.fromRect.top}px`,
                  width: transitionLayer.expanded
                    ? `${transitionLayer.toSize.width}px`
                    : `${transitionLayer.fromRect.width}px`,
                  height: transitionLayer.expanded
                    ? `${transitionLayer.toSize.height}px`
                    : `${transitionLayer.fromRect.height}px`,
                  borderRadius: transitionLayer.expanded ? '0px' : '16px',
                  transition:
                    'left 780ms cubic-bezier(0.22, 1, 0.36, 1), top 780ms cubic-bezier(0.22, 1, 0.36, 1), width 780ms cubic-bezier(0.22, 1, 0.36, 1), height 780ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 780ms cubic-bezier(0.22, 1, 0.36, 1)',
                }
              : {
                  left: '0px',
                  top: '0px',
                  width: '100%',
                  height: '100%',
                  borderRadius: '0px',
                  opacity: transitionLayer.expanded ? 1 : 0,
                  transform: transitionLayer.expanded ? 'scale(1)' : 'scale(1.06)',
                  transition:
                    'opacity 760ms cubic-bezier(0.22, 1, 0.36, 1), transform 780ms cubic-bezier(0.22, 1, 0.36, 1)',
                }
          }
        >
          <SlideSceneArtwork slide={HERO_SLIDES[transitionLayer.slideIdx] ?? backgroundSlide} />
        </div>
      )}

      {/* Contrast Scrims (guarantees crisp white text contrast in Light & Dark modes) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#03100E]/92 via-[#041815]/58 to-[#041815]/20"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-t from-black/75 via-transparent to-black/25"
      />

      {/* Top Sweeping Progress Bar */}
      <div className="absolute inset-x-0 top-0 z-30 h-[3px] overflow-hidden bg-white/15">
        <div
          key={`top-sweep-${cycleKey}`}
          className="hero-top-sweep h-full w-full bg-gradient-to-r from-[#006A4E] via-[#F42A41] to-[#F59E0B]"
          style={{
            animationPlayState: paused || tabHidden || reducedMotion ? 'paused' : 'running',
          }}
        />
      </div>

      {/* Main Hero Content Layer */}
      <div className="relative z-30 flex min-h-[585px] flex-col justify-between gap-8 p-6 pt-8 sm:min-h-[590px] sm:p-9 lg:min-h-[600px] lg:flex-row lg:items-end lg:p-11">
        {/* Left: Staggered Masked Editorial Content */}
        <div className="flex max-w-xl flex-col justify-end space-y-4 lg:max-w-[400px] lg:pb-3 xl:max-w-[396px]">
          {/* Top Accent Bar & Live Location Eyebrow */}
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="h-1 w-8 rounded-full bg-amber-400" />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-white/10 px-3 py-1 text-[11px] font-bold text-emerald-100 backdrop-blur-xs">
                <span className="live-radar-ping inline-flex h-2 w-2 rounded-full bg-[#F42A41] text-[#F42A41]" />
                <span className="py-0.5 leading-[1.45]">{t('Dhaka Live · 24+ Verified Pros')}</span>
              </span>
            </div>

            <div className="overflow-hidden py-1 -my-1">
              <div
                key={`eyebrow-${cycleKey}`}
                style={{ animationDelay: '60ms' }}
                className="hero-text-rise inline-flex items-center gap-1.5 py-0.5 text-xs font-extrabold uppercase leading-[1.45] tracking-[0.18em] text-emerald-200 sm:text-sm"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F42A41]" />
                <span>{lang === 'bn' ? activeEditorial.eyebrowBn : activeEditorial.eyebrowEn}</span>
              </div>
            </div>
          </div>

          {/* Bold 2-Line Display Headline with Overflow-Hidden Reveal Masks (Bangla diacritic safe) */}
          <h1 className="space-y-1 text-3xl font-extrabold uppercase leading-[1.32] tracking-tight text-white sm:text-5xl sm:leading-[1.26] lg:text-[54px] lg:leading-[1.26]">
            <span className="block overflow-hidden py-1.5 -my-1.5">
              <span
                key={`h1a-${cycleKey}`}
                style={{ animationDelay: '130ms' }}
                className="hero-text-rise block"
              >
                {t(activeEditorial.headlineLine1Key)}
              </span>
            </span>
            <span className="block overflow-hidden py-1.5 -my-1.5 text-emerald-300">
              <span
                key={`h1b-${cycleKey}`}
                style={{ animationDelay: '210ms' }}
                className="hero-text-rise block"
              >
                {t(activeEditorial.headlineLine2Key)}
              </span>
            </span>
          </h1>

          {/* Concise Description + Verified Pro Pill */}
          <div className="overflow-hidden py-1 -my-1">
            <div
              key={`desc-${cycleKey}`}
              style={{ animationDelay: '290ms' }}
              className="hero-text-rise space-y-3"
            >
              <p className="max-w-lg text-sm leading-relaxed text-slate-200 sm:text-base">
                {t(activeEditorial.descKey)}
              </p>

              <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-emerald-100 backdrop-blur-xs">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  <span>
                    {activeMeta.providerCount}+ {t('Verified Pros')}
                  </span>
                </span>
                <span className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-amber-200 backdrop-blur-xs">
                  {t('From')} ৳{Math.round(activeMeta.minPrice)}
                </span>
              </div>
            </div>
          </div>

          {/* CTA Row: Circular Accent Button + Glass Book Now Pill + Explore Services */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={`/book?category=${activeMeta.categoryId}`}
              aria-label={`${t('Book Now')} - ${t(activeEditorial.deckTitleKey)}`}
              className="btn-specular inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#006A4E] to-amber-500 text-white shadow-lg ring-2 ring-white/25"
            >
              <Wrench className="h-5 w-5" />
            </Link>

            <Link
              href={`/book?category=${activeMeta.categoryId}`}
              className="btn-specular inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/30 bg-white/15 px-6 py-2.5 text-sm font-extrabold text-white shadow-lg backdrop-blur-md hover:bg-white/25"
            >
              <span>{t('Book Now')}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href={`/services?category=${activeMeta.categoryId}`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span>{t('Explore Services')}</span>
            </Link>
          </div>
        </div>

        {/* Right: Floating Portrait Card Deck + Bottom Controls & Rolling Counter */}
        <div
          className="flex flex-col gap-4 lg:items-end"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocusCapture={() => setPaused(true)}
          onBlurCapture={() => setPaused(false)}
        >
          {/* Floating Rounded Portrait Cards Deck (order[1..4] visible, slot 5 off-edge buffer) */}
          <div className="w-full overflow-hidden sm:max-w-[588px] lg:w-[500px] lg:max-w-none xl:w-[656px]">
            <div
              className="flex gap-3 py-2"
              style={{
                transform: `translate3d(${deckShiftX}px, 0, 0)`,
                transition:
                  deckShiftX === 0
                    ? 'none'
                    : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              {deckSlots.map((slot) => {
                const slideIdx = order[slot];
                const slide = HERO_SLIDES[slideIdx];
                if (!slide) return null;

                const cardMeta = resolveSlideMeta(slide);
                const isHidden = hiddenDeckSlot === slot;
                const isOffscreenTail = slot === 5;

                return (
                  <button
                    key={slide.id}
                    ref={(el) => {
                      deckCardRefs.current[slot] = el;
                    }}
                    type="button"
                    aria-hidden={isOffscreenTail || undefined}
                    tabIndex={isOffscreenTail ? -1 : 0}
                    onClick={() => advanceToDeckSlot(slot)}
                    className={`group relative min-h-[190px] w-[124px] shrink-0 overflow-hidden rounded-2xl border border-white/20 text-left shadow-2xl transition duration-300 hover:-translate-y-1.5 hover:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-300 sm:min-h-[214px] sm:w-[140px] lg:min-h-[194px] lg:w-[118px] xl:min-h-[238px] xl:w-[155px] ${
                      cycleKey === 0 ? 'hero-deck-enter' : ''
                    } ${isHidden ? 'pointer-events-none opacity-0' : 'opacity-100'}`}
                  >
                    <SlideSceneArtwork slide={slide} variant="card" />

                    {/* Top Row: Frosted Service Icon Badge + Price Pill */}
                    <div className="relative z-20 flex items-center justify-between gap-1.5 p-2.5 sm:p-3">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-sm sm:h-8 sm:w-8">
                        <ServiceBadgeIcon kind={slide.sceneKind} />
                      </span>
                      <span className="rounded-full border border-white/15 bg-black/45 px-2 py-0.5 text-[10px] font-semibold leading-[1.45] text-white/95 backdrop-blur-sm">
                        ৳{Math.round(cardMeta.minPrice)}+
                      </span>
                    </div>

                    {/* Bottom Caption Overlay */}
                    <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/95 via-black/68 to-transparent p-3 pt-12 text-left sm:p-3.5">
                      <div className="mb-1.5 h-0.5 w-5 rounded-full bg-amber-400" />
                      <div className="truncate py-0.5 text-[10px] font-semibold leading-[1.45] tracking-wide text-emerald-300">
                        {lang === 'bn' ? slide.eyebrowBn : slide.eyebrowEn}
                      </div>
                      <div className="mt-0.5 line-clamp-2 py-0.5 text-xs font-extrabold leading-[1.45] text-white drop-shadow-sm sm:text-sm">
                        {t(slide.headlineLine1Key)}
                      </div>
                      <div className="truncate py-0.5 text-[10px] font-medium leading-[1.45] text-white/85 sm:text-[11px]">
                        {t(slide.headlineLine2Key)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls Bar: Circular Prev/Next Buttons + Progress Track + Rolling Slide Number */}
          <div className="flex w-full items-center gap-3 sm:max-w-[588px] lg:w-[500px] lg:max-w-none xl:w-[656px]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label={t('Previous slide')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-slate-950/60 text-white shadow-lg backdrop-blur-md transition-all hover:bg-slate-950/85"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => advanceToDeckSlot(1)}
                aria-label={t('Next slide')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/30 bg-slate-950/60 text-white shadow-lg backdrop-blur-md transition-all hover:bg-slate-950/85"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {/* Smooth Progress Fill Bar */}
            <div className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-white/20">
              <div
                className={`h-full rounded-full bg-gradient-to-r from-[#10B981] via-amber-400 to-[#F42A41] transition-all duration-500 ease-out ${
                  !paused && !tabHidden && !reducedMotion ? 'animate-pulse' : ''
                }`}
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            {/* Bold Rolling Slide Counter 01..06 */}
            <div className="h-9 overflow-hidden">
              <div
                key={`counter-${editorialSlideIdx}`}
                className="hero-counter-roll font-mono text-2xl font-black leading-9 tracking-tight text-white sm:text-3xl"
              >
                {formattedNumber}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
