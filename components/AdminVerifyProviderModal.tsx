'use client';

import React, { useState } from 'react';
import { Award, CheckCircle2, FileText, Loader2, ShieldCheck, X, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { AdminProviderReviewItem } from '@/lib/admin-overview-data';
import type { VerificationStatus } from '@/lib/schema-types';

export function AdminVerifyProviderModal({
  provider,
  onClose,
  onUpdated,
}: {
  provider: AdminProviderReviewItem;
  onClose: () => void;
  onUpdated: (next: {
    id: number;
    verificationStatus: VerificationStatus;
    nidVerified: boolean;
    certificateVerified: boolean;
    tradeTestPassed: boolean;
    verificationNotes: string | null;
  }) => void;
}) {
  const { t } = useAppPreferences();
  const [nidVerified, setNidVerified] = useState(provider.nidVerified);
  const [certificateVerified, setCertificateVerified] = useState(provider.certificateVerified);
  const [tradeTestPassed, setTradeTestPassed] = useState(provider.tradeTestPassed);
  const [verificationNotes, setVerificationNotes] = useState(provider.verificationNotes ?? '');
  const [busyAction, setBusyAction] = useState<'verified' | 'rejected' | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const allThreeChecked = nidVerified && certificateVerified && tradeTestPassed;

  async function submitDecision(nextStatus: 'verified' | 'rejected') {
    if (busyAction !== null) return;
    if (nextStatus === 'verified' && !allThreeChecked) {
      setErrorMsg(
        t('Complete all 3 checks (NID, Certificate/Experience, and Practical Trade Test) to approve.')
      );
      return;
    }

    setErrorMsg('');
    setBusyAction(nextStatus);
    try {
      const res = await fetch(`/api/admin/providers/${provider.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          verificationStatus: nextStatus,
          nidVerified,
          certificateVerified,
          tradeTestPassed,
          verificationNotes,
          rejectionReason: verificationNotes,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        verificationStatus?: VerificationStatus;
        nidVerified?: boolean;
        certificateVerified?: boolean;
        tradeTestPassed?: boolean;
        verificationNotes?: string | null;
      } | null;

      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not update provider verification.');
      } else {
        onUpdated({
          id: provider.id,
          verificationStatus: json.verificationStatus ?? nextStatus,
          nidVerified: Boolean(json.nidVerified),
          certificateVerified: Boolean(json.certificateVerified),
          tradeTestPassed: Boolean(json.tradeTestPassed),
          verificationNotes: json.verificationNotes ?? null,
        });
      }
    } catch {
      setErrorMsg('Network error updating provider.');
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-skill-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:rounded-3xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>{t('Verify Skills')}</span>
            </div>
            <h2
              id="verify-skill-modal-title"
              className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white"
            >
              {provider.name}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {provider.email} · {provider.serviceArea} · {provider.experienceYears} {t('yrs exp')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close')}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Submitted Proof Details */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs dark:border-slate-800 dark:bg-slate-950/60">
            <div className="flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100">
              <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{t('Submitted Credentials')}</span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  {t('NID Number')}:
                </span>{' '}
                <strong className="text-slate-900 dark:text-white">
                  {provider.nidNumber || provider.idNumber || '—'}
                </strong>
              </div>
              <div>
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  {t('Training Certificate / Trade Title')}:
                </span>{' '}
                <strong className="text-slate-900 dark:text-white">
                  {provider.certificateTitle || '—'}
                </strong>
              </div>
            </div>

            {provider.portfolioSummary && (
              <p className="rounded-xl bg-white p-2.5 text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                {provider.portfolioSummary}
              </p>
            )}

            {(provider.nidDocumentUrl || provider.certificateUrl) && (
              <div className="grid grid-cols-2 gap-3 pt-1">
                {provider.nidDocumentUrl && (
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-500 dark:text-slate-400">
                      {t('NID Photo')}
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={provider.nidDocumentUrl}
                      alt="NID Document"
                      className="h-28 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                    />
                  </div>
                )}
                {provider.certificateUrl && (
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-500 dark:text-slate-400">
                      {t('Certificate Photo')}
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={provider.certificateUrl}
                      alt="Certificate Document"
                      className="h-28 w-full rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 3 Interactive Hybrid Verification Checkboxes */}
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
              <Award className="h-4 w-4 text-emerald-600" />
              <span>{t('3-Step Skill Verification Checklist')}</span>
            </div>

            {(
              [
                [nidVerified, setNidVerified, 'NID & Identity Verified'],
                [certificateVerified, setCertificateVerified, 'Certificate & Experience Verified'],
                [tradeTestPassed, setTradeTestPassed, 'Practical Trade Test Passed'],
              ] as const
            ).map(([checked, setter, labelKey]) => (
              <label
                key={labelKey}
                className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-sm font-bold transition ${
                  checked
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => setter(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-emerald-600"
                />
                <span>{t(labelKey)}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              {t('Admin Note')}
            </label>
            <textarea
              rows={2}
              maxLength={1000}
              value={verificationNotes}
              onChange={(e) => setVerificationNotes(e.target.value)}
              placeholder={t('Write verification or rejection notes...')}
              className="w-full rounded-2xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <XCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!allThreeChecked && (
            <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              {t('Check all 3 boxes above to enable Approve.')}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={!allThreeChecked || busyAction !== null}
              onClick={() => submitDecision('verified')}
              className="inline-flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busyAction === 'verified' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              <span>{t('Approve')}</span>
            </button>

            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => submitDecision('rejected')}
              className="inline-flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 text-sm font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
            >
              {busyAction === 'rejected' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <span>{t('Reject')}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
