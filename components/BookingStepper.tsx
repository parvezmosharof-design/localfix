'use client';

import React from 'react';
import { CheckCircle2, Clock, Navigation, Truck, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { BookingStatus } from '@/lib/schema-types';

const STEPS: Array<{
  key: 'pending' | 'confirmed' | 'in_progress' | 'completed';
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'pending', label: 'Pending', icon: Clock },
  { key: 'confirmed', label: 'Confirmed', icon: CheckCircle2 },
  { key: 'in_progress', label: 'On the way', icon: Truck },
  { key: 'completed', label: 'Completed', icon: Navigation },
];

const STATUS_INDEX: Record<string, number> = {
  pending: 0,
  confirmed: 1,
  in_progress: 2,
  completed: 3,
};

export function BookingStepper({ status }: { status: BookingStatus }) {
  const { t } = useAppPreferences();

  if (status === 'cancelled' || status === 'rejected') {
    return (
      <div className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-300">
        <XCircle className="h-4 w-4 shrink-0" />
        <span>{t(status === 'rejected' ? 'Declined' : 'Cancelled')}</span>
      </div>
    );
  }

  const activeIdx = STATUS_INDEX[status] ?? 0;

  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2" role="progressbar" aria-valuenow={activeIdx + 1} aria-valuemin={1} aria-valuemax={4}>
      {STEPS.map((step, idx) => {
        const Icon = step.icon;
        const reached = idx <= activeIdx;
        const current = idx === activeIdx;

        return (
          <div key={step.key} className="flex flex-col items-center text-center">
            <div className="mb-1.5 flex w-full items-center gap-1">
              <div
                className={`h-1.5 w-full rounded-full transition-colors ${
                  reached
                    ? status === 'completed'
                      ? 'bg-emerald-500'
                      : 'bg-blue-600'
                    : 'bg-slate-200 dark:bg-slate-700'
                }`}
              />
            </div>
            <div
              className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs transition ${
                current
                  ? 'bg-blue-600 text-white shadow-sm ring-4 ring-blue-500/20'
                  : reached
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
            </div>
            <span
              className={`mt-1 text-[11px] font-semibold leading-tight ${
                reached ? 'text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'
              }`}
            >
              {t(step.label)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
