'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Award, ShieldCheck, Star, XCircle } from 'lucide-react';
import { AdminVerifyProviderModal } from './AdminVerifyProviderModal';
import { useAppPreferences } from './AppProviders';
import type { VerificationStatus } from '@/lib/schema-types';

export interface AdminProviderRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  serviceArea: string;
  experienceYears: number;
  idNumber: string | null;
  nidNumber: string | null;
  nidDocumentUrl: string | null;
  certificateTitle: string | null;
  certificateUrl: string | null;
  portfolioSummary: string | null;
  nidVerified: boolean;
  certificateVerified: boolean;
  tradeTestPassed: boolean;
  verificationNotes: string | null;
  verificationStatus: VerificationStatus;
  isOnline: boolean;
  serviceCount: number;
  completedJobs: number;
  avgRating: number;
}

export function AdminProvidersClient({
  initialProviders,
}: {
  initialProviders: AdminProviderRow[];
}) {
  const { t } = useAppPreferences();
  const [providers, setProviders] = useState<AdminProviderRow[]>(initialProviders);
  const [filter, setFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [reviewingPro, setReviewingPro] = useState<AdminProviderRow | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    if (filter === 'all') return providers;
    return providers.filter((p) => p.verificationStatus === filter);
  }, [providers, filter]);

  async function updateStatus(id: number, verificationStatus: VerificationStatus) {
    if (busyId !== null) return;
    setErrorMsg('');
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/providers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ verificationStatus }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not update provider.');
      } else {
        setProviders((prev) =>
          prev.map((p) => (p.id === id ? { ...p, verificationStatus } : p))
        );
      }
    } catch {
      setErrorMsg('Network error updating provider.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('Providers')} ({providers.length})
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {t('Verify, approve, or reject technician accounts.')}
          </p>
        </div>
        <Link
          href="/admin"
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          ← {t('Overview')}
        </Link>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All'],
            ['pending', 'Pending'],
            ['verified', 'Verified'],
            ['rejected', 'Rejected'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`min-h-[42px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
              filter === k
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
            }`}
          >
            {t(lbl)}
          </button>
        ))}
      </div>

      <div className="space-y-3">
        {filtered.map((p) => (
          <div
            key={p.id}
            className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{p.name}</h2>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold capitalize ${
                    p.verificationStatus === 'verified'
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                      : p.verificationStatus === 'rejected'
                        ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                  }`}
                >
                  {t(p.verificationStatus === 'verified' ? 'Verified' : p.verificationStatus === 'rejected' ? 'Rejected' : 'Pending')}
                </span>
                {p.isOnline && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                    ● {t('Online')}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {p.email} {p.phone ? `· ${p.phone}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                <span>📍 {p.serviceArea}</span>
                <span>{p.serviceCount} {t('Services')}</span>
                <span>{p.completedJobs} {t('jobs')}</span>
                <span className="inline-flex items-center gap-0.5 text-amber-500">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {p.avgRating.toFixed(1)}
                </span>
                <span>{p.experienceYears} {t('yrs exp')}</span>
              </div>
              {(p.certificateTitle || p.nidVerified || p.certificateVerified || p.tradeTestPassed) && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px] font-bold">
                  {p.verificationStatus === 'verified' &&
                    p.nidVerified &&
                    p.certificateVerified &&
                    p.tradeTestPassed && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        <ShieldCheck className="h-3 w-3" />
                        {t('NID & Skill Verified')}
                      </span>
                    )}
                  {p.certificateTitle && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                      <Award className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                      {p.certificateTitle}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId === p.id}
                onClick={() => setReviewingPro(p)}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-emerald-600 px-4 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>{t('Verify Skills')}</span>
              </button>
              {p.verificationStatus !== 'rejected' && (
                <button
                  type="button"
                  disabled={busyId === p.id}
                  onClick={() => updateStatus(p.id, 'rejected')}
                  className="inline-flex min-h-[46px] items-center rounded-2xl border border-rose-200 bg-rose-50 px-4 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {t('Reject')}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {reviewingPro && (
        <AdminVerifyProviderModal
          provider={reviewingPro}
          onClose={() => setReviewingPro(null)}
          onUpdated={(next) => {
            setProviders((prev) =>
              prev.map((item) =>
                item.id === next.id
                  ? {
                      ...item,
                      verificationStatus: next.verificationStatus,
                      nidVerified: next.nidVerified,
                      certificateVerified: next.certificateVerified,
                      tradeTestPassed: next.tradeTestPassed,
                      verificationNotes: next.verificationNotes,
                    }
                  : item
              )
            );
            setReviewingPro(null);
          }}
        />
      )}
    </div>
  );
}
