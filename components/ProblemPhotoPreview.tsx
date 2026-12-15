'use client';

import React, { useState } from 'react';
import { Camera, Maximize2, X } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

export function ProblemPhotoPreview({
  photoUrl,
  compact = false,
}: {
  photoUrl: string | null | undefined;
  compact?: boolean;
}) {
  const { t } = useAppPreferences();
  const [open, setOpen] = useState(false);

  if (!photoUrl) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`group flex items-center gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-2 text-left transition hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950/60 ${
          compact ? 'w-fit' : 'w-full sm:w-auto'
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photoUrl}
          alt={t('Attached Problem Photo')}
          className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
        />
        <div className="min-w-0 pr-1">
          <div className="flex items-center gap-1 text-xs font-extrabold text-slate-800 dark:text-slate-100">
            <Camera className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>{t('Problem Photo')}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-blue-600 group-hover:underline dark:text-blue-400">
            <Maximize2 className="h-3 w-3" />
            <span>{t('Tap to enlarge')}</span>
          </div>
        </div>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl rounded-3xl border border-slate-700 bg-slate-900 p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-200">
                📷 {t('Attached Problem Photo')}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t('Close')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt={t('Attached Problem Photo')}
              className="max-h-[75vh] w-full rounded-2xl bg-black object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
