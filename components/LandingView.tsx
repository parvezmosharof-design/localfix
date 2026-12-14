'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Database, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { SessionUser } from '@/lib/schema-types';

export interface CategorySummary {
  id: number;
  name: string;
  icon: string;
  serviceCount: number;
}

const CATEGORY_COLORS: Record<string, string> = {
  electrical:
    'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-200',
  plumbing:
    'border-sky-200 bg-sky-50/90 text-sky-950 dark:border-sky-700/50 dark:bg-sky-950/30 dark:text-sky-200',
  'ac repair':
    'border-cyan-200 bg-cyan-50/90 text-cyan-950 dark:border-cyan-700/50 dark:bg-cyan-950/30 dark:text-cyan-200',
  cleaning:
    'border-emerald-200 bg-emerald-50/90 text-emerald-950 dark:border-emerald-700/50 dark:bg-emerald-950/30 dark:text-emerald-200',
  painting:
    'border-violet-200 bg-violet-50/90 text-violet-950 dark:border-violet-700/50 dark:bg-violet-950/30 dark:text-violet-200',
  carpentry:
    'border-orange-200 bg-orange-50/90 text-orange-950 dark:border-orange-700/50 dark:bg-orange-950/30 dark:text-orange-200',
};

function getCategoryStyle(name: string): string {
  const key = name.trim().toLowerCase();
  return (
    CATEGORY_COLORS[key] ??
    'border-blue-200 bg-blue-50/90 text-blue-950 dark:border-blue-700/50 dark:bg-blue-950/30 dark:text-blue-200'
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
    <div className="space-y-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-[#132042] to-indigo-950 p-6 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-12 left-10 h-44 w-44 rounded-full bg-emerald-500/20 blur-3xl" />

        <div className="relative max-w-2xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>{t('Trusted Local Marketplace · Dhaka')}</span>
          </div>

          <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
            {t('Book a trusted pro in minutes, without hassle.')}
          </h1>

          <p className="text-sm leading-relaxed text-slate-300 sm:text-base">
            {t(
              'Electricians, plumbers, AC technicians & cleaners across Dhaka with clear BDT pricing and instant mobile booking.'
            )}
          </p>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
            {user ? (
              <Link
                href={dashboardHref}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
              >
                <span>{t('Open Dashboard')}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:brightness-110"
                >
                  <span>{t('Find a Service Pro')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/register?role=provider"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                >
                  <Sparkles className="h-4 w-4 text-emerald-300" />
                  <span>{t('Join as a Pro')}</span>
                </Link>
              </>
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
          <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
            {t('All Categories')}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={user ? dashboardHref : `/login`}
              className={`group flex min-h-[112px] flex-col justify-between rounded-2xl border p-4 transition hover:-translate-y-0.5 hover:shadow-md ${getCategoryStyle(cat.name)}`}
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

      {/* Platform Highlights */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900 dark:text-white sm:text-xl">
          {t('Why LocalFix v2')}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
              <Smartphone className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">{t('Fast & Mobile-First')}</h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('Built for 1-hand smartphone use with clear Bengali & English labels.')}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="font-bold text-slate-900 dark:text-white">
              {t('Verified Professionals')}
            </h3>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('ID-checked local technicians across Dhaka neighborhoods.')}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900">
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-400">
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
