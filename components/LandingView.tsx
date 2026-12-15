'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Database, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BangladeshMapBackdrop } from './BangladeshMapBackdrop';
import { DynamicServiceShowcase } from './DynamicServiceShowcase';
import { ExpandingHeroShowcase } from './ExpandingHeroShowcase';
import { ReviewsMarquee } from './ReviewsMarquee';
import { ScrollRevealBand } from './ScrollRevealBand';
import type { SessionUser } from '@/lib/schema-types';

export interface CategorySummary {
  id: number;
  name: string;
  icon: string;
  serviceCount: number;
  providerCount?: number;
  minPrice?: number;
}

const CATEGORY_COLORS: Record<string, string> = {
  electrical:
    'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200',
  plumbing:
    'border-emerald-200 bg-[#ECFDF5] text-[#022C22] dark:border-emerald-700/50 dark:bg-emerald-950/35 dark:text-emerald-200',
  'ac repair':
    'border-cyan-200 bg-cyan-50/90 text-cyan-950 dark:border-cyan-700/50 dark:bg-cyan-950/30 dark:text-cyan-200',
  cleaning:
    'border-teal-200 bg-teal-50/90 text-teal-950 dark:border-teal-700/50 dark:bg-teal-950/30 dark:text-teal-200',
  painting:
    'border-rose-200 bg-rose-50/90 text-rose-950 dark:border-rose-700/50 dark:bg-rose-950/30 dark:text-rose-200',
  carpentry:
    'border-orange-200 bg-orange-50/90 text-orange-950 dark:border-orange-700/50 dark:bg-orange-950/30 dark:text-orange-200',
};

function getCategoryStyle(name: string): string {
  const key = name.trim().toLowerCase();
  return (
    CATEGORY_COLORS[key] ??
    'border-emerald-200 bg-[#ECFDF5]/90 text-[#022C22] dark:border-emerald-700/50 dark:bg-emerald-950/30 dark:text-emerald-200'
  );
}

export function LandingView({
  user,
  categories,
}: {
  user: SessionUser | null;
  categories: CategorySummary[];
}) {
  const { t } = useAppPreferences();

  const dashboardHref =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'provider'
        ? '/provider'
        : '/customer';

  return (
    <div className="space-y-10">
      {/* Bangladesh Emerald Hero Banner + Map Radar + Interactive Expanding Spotlights */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#022C22] via-[#0B1120] to-[#064E3B] p-6 text-white shadow-xl sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-60 w-60 rounded-full bg-emerald-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-14 left-12 h-52 w-52 rounded-full bg-[#F42A41]/15 blur-3xl"
        />

        <div className="relative z-10 grid items-center gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-white/10 px-3.5 py-1 text-xs font-bold text-emerald-200 backdrop-blur-xs">
              <span className="live-radar-ping inline-flex h-2 w-2 rounded-full bg-[#F42A41] text-[#F42A41]" />
              <span>{t('Trusted Local Marketplace · Dhaka')}</span>
            </div>

            <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
              {t('Book a trusted pro in minutes, without hassle.')}
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-slate-200 sm:text-base">
              {t(
                'Electricians, plumbers, AC technicians & cleaners across Dhaka with clear BDT pricing and instant mobile booking.'
              )}
            </p>

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
              <Link
                href="/book"
                className="btn-specular inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-6 py-3 text-sm font-extrabold text-white shadow-lg"
              >
                <span>📍 {t('Find Nearby Pro')}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {user ? (
                <Link
                  href={dashboardHref}
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  <span>{t('Open Dashboard')}</span>
                </Link>
              ) : (
                <Link
                  href="/services"
                  className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <span>{t('Browse Services')}</span>
                </Link>
              )}
            </div>
          </div>

          <div className="relative flex h-[210px] items-center justify-center rounded-3xl border border-white/10 bg-white/[0.04] p-2 sm:h-[250px] lg:col-span-5">
            <BangladeshMapBackdrop className="h-full w-full max-w-[260px]" />
          </div>
        </div>

        {/* Expanding Spotlight Cards inside the Hero Stage */}
        <div className="relative z-10 mt-7 border-t border-white/15 pt-6">
          <ExpandingHeroShowcase categories={categories} />
        </div>
      </section>

      {/* Vibrant Categories Grid */}
      <section id="categories" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
            {t('Popular Categories')}
          </h2>
          <Link
            href="/services"
            className="text-xs font-extrabold text-[#006A4E] hover:underline dark:text-emerald-400"
          >
            {t('Browse Services')} →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/book?category=${cat.id}`}
              className={`card-hover-lift group flex min-h-[116px] flex-col justify-between rounded-2xl border p-4 ${getCategoryStyle(cat.name)}`}
            >
              <span className="text-3xl leading-none" aria-hidden="true">
                {cat.icon}
              </span>
              <div>
                <div className="font-bold">{t(cat.name)}</div>
                <div className="mt-0.5 text-xs opacity-75">
                  {cat.serviceCount} {t('Services')}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Dynamic Color-Shifting Service Explorer Band */}
      <DynamicServiceShowcase categories={categories} />

      {/* Scroll-Reveal Trust Manifesto */}
      <ScrollRevealBand />

      {/* Verified Dhaka Neighborhood Reviews Marquee */}
      <ReviewsMarquee />

      {/* Platform Highlights */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
          {t('Why LocalFix v2')}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="card-hover-lift rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
              <Smartphone className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">{t('Fast & Mobile-First')}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('Built for 1-hand smartphone use with clear Bengali & English labels.')}
            </p>
          </div>

          <div className="card-hover-lift rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-[#D97706] dark:bg-amber-500/20 dark:text-amber-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">
              {t('Verified Professionals')}
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('ID-checked local technicians across Dhaka neighborhoods.')}
            </p>
          </div>

          <div className="card-hover-lift rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-[#F42A41] dark:bg-rose-500/20 dark:text-rose-300">
              <Database className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">
              {t('Same Supabase Database')}
            </h3>
            <p className="mt-1 flex items-start gap-1.5 text-sm text-slate-600 dark:text-slate-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <span>{t('Zero downtime upgrade with instant login for existing accounts.')}</span>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
