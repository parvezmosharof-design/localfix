'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';
import { useAppPreferences } from '@/components/AppProviders';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useAppPreferences();

  return (
    <div className="mx-auto flex max-w-md flex-col items-center justify-center py-12">
      <div className="w-full space-y-5 rounded-3xl border border-rose-200 bg-white p-6 text-center shadow-soft dark:border-rose-900/60 dark:bg-navy-900 sm:p-8">
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300">
          <AlertTriangle className="h-7 w-7" />
        </span>

        <div className="space-y-1.5">
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-white">
            {t('Something went wrong')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {t('A temporary connection issue occurred. Please try again.')}
          </p>
          {error.digest && (
            <p className="pt-1 font-mono text-[11px] text-slate-400">#{error.digest}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:brightness-110"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{t('Try again')}</span>
          </button>

          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Home className="h-4 w-4" />
            <span>{t('Back to Home')}</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
