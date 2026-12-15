'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, KeyRound, Loader2, X } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

export function StartJobPinModal({
  bookingId,
  customerName,
  serviceName,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  bookingId: number;
  customerName?: string;
  serviceName?: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: (otp: string) => void | Promise<void>;
}) {
  const { t } = useAppPreferences();
  const [pin, setPin] = useState('');

  useEffect(() => {
    setPin('');
  }, [bookingId]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || pin.trim().length !== 4) return;
    void onSubmit(pin.trim());
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-pin-title"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div className="flex items-start gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="start-pin-title"
                className="text-base font-extrabold text-slate-900 dark:text-white"
              >
                {t('Enter 4-Digit Start PIN')}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                #{bookingId}
                {serviceName ? ` · ${serviceName}` : ''}
                {customerName ? ` · ${customerName}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="mt-4 space-y-4">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {t('Ask the customer for their 4-digit Job Start PIN to begin work.')}
          </p>

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{t(error)}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="start-job-pin-input"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400"
            >
              {t('4-Digit Start PIN')}
            </label>
            <input
              id="start-job-pin-input"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoFocus
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="min-h-[56px] w-full rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 py-2 text-center font-mono text-2xl font-extrabold tracking-[0.45em] text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {t('Cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || pin.length !== 4}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 text-sm font-extrabold text-white shadow-md hover:brightness-110 disabled:opacity-55"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{t('Verify & Start Job')}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
