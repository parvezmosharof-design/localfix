'use client';

import React from 'react';
import { CheckCircle2, Database, ShieldCheck, User as UserIcon } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { SessionUser } from '@/lib/schema-types';

export interface DashboardStat {
  label: string;
  value: string | number;
  tone: 'blue' | 'amber' | 'emerald' | 'indigo';
}

const TONE_CLASSES: Record<DashboardStat['tone'], string> = {
  blue: 'border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-200',
  amber:
    'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200',
  emerald:
    'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200',
  indigo:
    'border-indigo-200 bg-indigo-50 text-indigo-900 dark:border-indigo-800/50 dark:bg-indigo-950/40 dark:text-indigo-200',
};

export function DashboardShellCard({
  titleKey,
  user,
  badgeText,
  stats,
  extraMeta,
}: {
  titleKey: string;
  user: SessionUser;
  badgeText?: string;
  stats: DashboardStat[];
  extraMeta?: Array<{ label: string; value: string }>;
}) {
  const { t } = useAppPreferences();

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{t('Phase 1 Connected')}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{t(titleKey)}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t(
              'Connected to Supabase PostgreSQL via Next.js App Router + stateless signed cookie auth.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/70 sm:self-center">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-sm font-bold text-white">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-900 dark:text-white">
              {user.name}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span className="capitalize font-semibold">{user.role}</span>
              {badgeText && (
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-200">
                  {t(badgeText)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Metrics Grid */}
      <section id="metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className={`rounded-2xl border p-4 shadow-sm ${TONE_CLASSES[stat.tone]}`}
          >
            <div className="text-2xl font-extrabold">{stat.value}</div>
            <div className="mt-1 text-xs font-semibold opacity-85">{t(stat.label)}</div>
          </div>
        ))}
      </section>

      {/* Account & Connection Details */}
      <section
        id="account"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-navy-900"
      >
        <div className="mb-4 flex items-center gap-2">
          <Database className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t('Phase 1 Connected')}
          </h2>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <UserIcon className="h-3.5 w-3.5" />
              <span>{t('Signed in as')}</span>
            </dt>
            <dd className="mt-1 font-bold text-slate-900 dark:text-white">
              {user.name} ({user.email})
            </dd>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{t('Role')}</span>
            </dt>
            <dd className="mt-1 font-bold capitalize text-slate-900 dark:text-white">{user.role}</dd>
          </div>

          {extraMeta?.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t(item.label)}
              </dt>
              <dd className="mt-1 font-bold text-slate-900 dark:text-white">{item.value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
