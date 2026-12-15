'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Search,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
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
    <div className="space-y-9">
      {/* Centerpiece Continuous Full-Bleed Card-Opening Animated Hero */}
      <ExpandingHeroShowcase categories={categories} />

      {/* Sleek Liquid-Glass Search Bar & Role Quick Actions */}
      <section className="liquid-glass rounded-3xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <form action="/services" method="get" className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                name="q"
                placeholder={t('Search AC repair, plumbing, wiring...')}
                aria-label={t('Search services...')}
                className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-white/90 py-2.5 pl-10 pr-4 text-base text-slate-900 outline-none focus:border-[#006A4E] dark:border-slate-700 dark:bg-slate-950/85 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="btn-specular inline-flex min-h-[48px] shrink-0 items-center justify-center rounded-2xl bg-[#006A4E] px-5 text-sm font-extrabold text-white shadow-sm hover:bg-[#00523C] dark:bg-emerald-600 dark:hover:bg-emerald-500"
            >
              {t('Search')}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/book"
              className="btn-specular inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-4 text-xs font-extrabold text-white shadow-sm"
            >
              <span>📍 {t('Find Nearby Pro')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            {user && (
              <Link
                href={dashboardHref}
                className="inline-flex min-h-[46px] items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {t('Open Dashboard')}
              </Link>
            )}
          </div>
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
