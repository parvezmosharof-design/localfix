'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, Search, Users } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

export interface ServiceCategoryItem {
  id: number;
  name: string;
  icon: string;
  serviceCount: number;
}

export interface ServiceCatalogItem {
  id: number;
  categoryId: number;
  name: string;
  description: string | null;
  basePrice: number;
  minPrice: number;
  durationMinutes: number;
  categoryName: string;
  icon: string;
  providerCount: number;
}

const BADGE_THEMES: Record<string, string> = {
  electrical: 'bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-500/20 dark:text-amber-200 dark:border-amber-700/40',
  plumbing: 'bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-500/20 dark:text-sky-200 dark:border-sky-700/40',
  'ac repair': 'bg-cyan-100 text-cyan-900 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-200 dark:border-cyan-700/40',
  cleaning: 'bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-700/40',
  painting: 'bg-violet-100 text-violet-900 border-violet-200 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-700/40',
  carpentry: 'bg-orange-100 text-orange-900 border-orange-200 dark:bg-orange-500/20 dark:text-orange-200 dark:border-orange-700/40',
};

function getBadgeStyle(categoryName: string): string {
  return (
    BADGE_THEMES[categoryName.trim().toLowerCase()] ??
    'bg-blue-100 text-blue-900 border-blue-200 dark:bg-blue-500/20 dark:text-blue-200 dark:border-blue-700/40'
  );
}

export function ServicesCatalogueClient({
  categories,
  services,
  initialCategoryId,
  initialQuery,
}: {
  categories: ServiceCategoryItem[];
  services: ServiceCatalogItem[];
  initialCategoryId: number;
  initialQuery: string;
}) {
  const { t } = useAppPreferences();
  const [selectedCat, setSelectedCat] = useState<number>(initialCategoryId);
  const [queryText, setQueryText] = useState<string>(initialQuery);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return services.filter((s) => {
      if (selectedCat > 0 && s.categoryId !== selectedCat) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.categoryName.toLowerCase().includes(q) ||
        (s.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [services, selectedCat, queryText]);

  return (
    <div className="space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {t('Service Catalogue')}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('Pick a service to see nearby verified pros with upfront BDT rates.')}
            </p>
          </div>
          <Link
            href="/book"
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:brightness-110"
          >
            <span>📍 {t('Find Nearby Pro')}</span>
          </Link>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={t('Search services...')}
            className="min-h-[48px] w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCat(0)}
            className={`min-h-[42px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
              selectedCat === 0
                ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {t('All')}
          </button>
          {categories.map((c) => {
            const active = selectedCat === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSelectedCat(c.id)}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                    : `${getBadgeStyle(c.name)} hover:brightness-95`
                }`}
              >
                <span aria-hidden="true">{c.icon}</span>
                <span>{t(c.name)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Services Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-soft dark:border-slate-800 dark:bg-navy-900">
          <div className="text-4xl">🔍</div>
          <p className="mt-3 text-base font-bold text-slate-800 dark:text-slate-100">
            {t('No services matched your search.')}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCat(0);
              setQueryText('');
            }}
            className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
          >
            {t('Show all services')}
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => (
            <div
              key={s.id}
              className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-soft transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-navy-900"
            >
              <div className="flex items-start gap-3.5">
                <span
                  className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border text-2xl ${getBadgeStyle(s.categoryName)}`}
                  aria-hidden="true"
                >
                  {s.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {s.name}
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <span>{t(s.categoryName)}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {s.durationMinutes} {t('min')}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" />
                      {s.providerCount} {t('pros')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    {t('From')}
                  </div>
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    ৳{Math.round(s.minPrice)}
                  </div>
                </div>

                <Link
                  href={`/book?service=${s.id}`}
                  className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110"
                >
                  <span>{t('Book Now')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
