'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, KeyRound, ShieldCheck, Users } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { CategorySummary } from './LandingView';

interface ThemePreset {
  glowClass: string;
  tabActiveClass: string;
  watermark: string;
  descKey: string;
}

const THEME_PRESETS: Record<string, ThemePreset> = {
  plumbing: {
    glowClass:
      'from-[#006A4E]/16 via-teal-500/10 to-transparent dark:from-emerald-500/20 dark:via-teal-500/10',
    tabActiveClass: 'bg-[#006A4E] text-white border-[#006A4E] dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-400',
    watermark: 'PLUMBING',
    descKey: 'Taps, pipes, blocked drains, and water tank experts ready across Dhaka.',
  },
  electrical: {
    glowClass:
      'from-amber-500/18 via-yellow-400/10 to-transparent dark:from-amber-500/20 dark:via-amber-400/10',
    tabActiveClass: 'bg-[#D97706] text-white border-[#D97706]',
    watermark: 'ELECTRICAL',
    descKey: 'Certified switchboard, fan, inverter, and full wiring troubleshooting.',
  },
  'ac repair': {
    glowClass:
      'from-cyan-500/18 via-sky-500/10 to-transparent dark:from-cyan-500/20 dark:via-sky-500/10',
    tabActiveClass: 'bg-cyan-700 text-white border-cyan-700 dark:bg-cyan-500 dark:text-slate-950',
    watermark: 'AC REPAIR',
    descKey: 'Split & window AC deep wash, cooling check, gas refill, and installation.',
  },
  cleaning: {
    glowClass:
      'from-emerald-500/18 via-[#006A4E]/10 to-transparent dark:from-emerald-400/20 dark:via-teal-500/10',
    tabActiveClass: 'bg-[#006A4E] text-white border-[#006A4E] dark:bg-emerald-500 dark:text-slate-950',
    watermark: 'CLEANING',
    descKey: 'Sparkling home, kitchen, sofa, and post-move deep cleaning crews.',
  },
  painting: {
    glowClass:
      'from-[#F42A41]/15 via-rose-500/10 to-transparent dark:from-[#F42A41]/22 dark:via-rose-500/10',
    tabActiveClass: 'bg-[#F42A41] text-white border-[#F42A41]',
    watermark: 'PAINTING',
    descKey: 'Clean interior & exterior primer, damp treatment, and smooth wall coats.',
  },
  carpentry: {
    glowClass:
      'from-orange-500/16 via-amber-500/10 to-transparent dark:from-orange-500/20 dark:via-amber-500/10',
    tabActiveClass: 'bg-orange-700 text-white border-orange-700 dark:bg-orange-500 dark:text-slate-950',
    watermark: 'CARPENTRY',
    descKey: 'Door locks, hinges, wardrobes, and custom woodwork repaired on site.',
  },
  mechanic: {
    glowClass:
      'from-slate-600/16 via-blue-500/10 to-transparent dark:from-slate-500/20 dark:via-indigo-500/10',
    tabActiveClass: 'bg-slate-800 text-white border-slate-800 dark:bg-slate-200 dark:text-slate-950',
    watermark: 'MECHANIC',
    descKey: 'On-demand bike, car battery, brake, and generator diagnostics near you.',
  },
};

function getPreset(name: string): ThemePreset {
  const key = name.trim().toLowerCase();
  return (
    THEME_PRESETS[key] ?? {
      glowClass: 'from-[#006A4E]/15 via-emerald-500/10 to-transparent',
      tabActiveClass: 'bg-[#006A4E] text-white border-[#006A4E]',
      watermark: name.toUpperCase(),
      descKey: 'Verified technicians across Dhaka with transparent upfront BDT pricing.',
    }
  );
}

export function DynamicServiceShowcase({
  categories,
}: {
  categories: CategorySummary[];
}) {
  const { t } = useAppPreferences();
  const displayCats = useMemo(() => categories.slice(0, 6), [categories]);
  const [selectedId, setSelectedId] = useState<number>(displayCats[0]?.id ?? 1);

  const activeCat = useMemo(
    () => displayCats.find((c) => c.id === selectedId) ?? displayCats[0],
    [displayCats, selectedId]
  );

  if (!activeCat) return null;
  const preset = getPreset(activeCat.name);

  return (
    <section className="relative overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-5 shadow-soft transition-colors duration-500 dark:border-slate-800 dark:bg-navy-900 sm:p-8">
      {/* Soft Color-Shifting Radial Ambient Backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-gradient-to-br transition-all duration-500 ${preset.glowClass}`}
      />

      {/* Giant Low-Opacity Stylized Background Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-4 right-2 select-none font-black uppercase tracking-[0.12em] text-slate-900/[0.045] transition-all duration-500 dark:text-white/[0.06] sm:text-7xl md:text-8xl"
        style={{ fontSize: 'clamp(2.75rem, 8vw, 5.5rem)', lineHeight: 1 }}
      >
        {preset.watermark}
      </div>

      <div className="relative z-10 space-y-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-extrabold text-[#006A4E] dark:bg-emerald-500/15 dark:text-emerald-300">
              <span>⚡ {t('Service Explorer')}</span>
            </span>
            <h2 className="mt-2 text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
              {t('Explore verified services by category')}
            </h2>
          </div>

          <Link
            href="/services"
            className="text-xs font-extrabold text-[#006A4E] hover:underline dark:text-emerald-400"
          >
            {t('All Categories')} →
          </Link>
        </div>

        {/* Category Tabs */}
        <div className="flex flex-wrap gap-2">
          {displayCats.map((cat) => {
            const isActive = cat.id === activeCat.id;
            const catPreset = getPreset(cat.name);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedId(cat.id)}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-extrabold transition ${
                  isActive
                    ? `${catPreset.tabActiveClass} shadow-sm`
                    : 'border-slate-200 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                <span aria-hidden="true">{cat.icon}</span>
                <span>{t(cat.name)}</span>
              </button>
            );
          })}
        </div>

        {/* Two-Column Interactive Showcase */}
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-white/90 text-3xl shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-slate-700">
                {activeCat.icon}
              </span>
              <div>
                <h3 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                  {t(activeCat.name)}
                </h3>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {activeCat.serviceCount} {t('Services')} · {t('Dhaka Coverage')}
                </p>
              </div>
            </div>

            <p className="max-w-xl text-sm leading-relaxed text-slate-700 dark:text-slate-200 sm:text-base">
              {t(preset.descKey)}
            </p>

            <div className="flex flex-wrap gap-2.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-800/80 dark:ring-slate-700">
                <ShieldCheck className="h-4 w-4 text-[#006A4E] dark:text-emerald-400" />
                <span>{t('NID & Skill Verified')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-800/80 dark:ring-slate-700">
                <KeyRound className="h-4 w-4 text-[#D97706]" />
                <span>{t('Job Start PIN')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/80 px-3 py-1.5 ring-1 ring-slate-200/80 dark:bg-slate-800/80 dark:ring-slate-700">
                <CheckCircle2 className="h-4 w-4 text-[#006A4E] dark:text-emerald-400" />
                <span>{t('Upfront BDT Pricing')}</span>
              </span>
            </div>
          </div>

          {/* Right-Side Liquid Glass Quick-Book Preview Card */}
          <div className="lg:col-span-5">
            <div className="liquid-glass card-hover-lift rounded-3xl p-5 sm:p-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#006A4E] dark:text-emerald-300">
                    {t('Quick-Book Preview')}
                  </span>
                  <h4 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                    {activeCat.icon} {t(activeCat.name)}
                  </h4>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t('Verified')}</span>
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-50/90 p-3 dark:bg-slate-950/60">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <Users className="h-3.5 w-3.5 text-[#006A4E] dark:text-emerald-400" />
                    <span>{t('Verified Pros')}</span>
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-slate-900 dark:text-white">
                    {activeCat.providerCount ?? 3}+
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50/90 p-3 dark:bg-slate-950/60">
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {t('Starting from')}
                  </div>
                  <div className="mt-1 text-xl font-extrabold text-[#006A4E] dark:text-emerald-400">
                    ৳{Math.round(activeCat.minPrice ?? 400)}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <Link
                  href={`/book?category=${activeCat.id}`}
                  className="btn-specular inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-3 text-sm font-extrabold text-white shadow-md"
                >
                  <span>
                    {t('Book')} {t(activeCat.name)} {t('Pro')}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href={`/services?category=${activeCat.id}`}
                  className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-slate-200/80 bg-white/70 px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200"
                >
                  {t('View services & rates')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
