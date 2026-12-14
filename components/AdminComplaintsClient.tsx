'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, X, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { ComplaintStatus, PaymentStatus } from '@/lib/schema-types';

export interface AdminComplaintItem {
  id: number;
  bookingId: number | null;
  subject: string;
  message: string;
  status: ComplaintStatus;
  adminResponse: string | null;
  reporterName: string;
  reporterEmail: string;
  reporterRole: string;
  serviceName: string | null;
  bookingPaymentStatus: PaymentStatus | null;
  bookingPrice: number | null;
}

export function AdminComplaintsClient({
  initialComplaints,
}: {
  initialComplaints: AdminComplaintItem[];
}) {
  const { t } = useAppPreferences();
  const [complaints, setComplaints] = useState<AdminComplaintItem[]>(initialComplaints);
  const [filter, setFilter] = useState<'all' | 'open' | 'investigating' | 'resolved'>('all');
  const [active, setActive] = useState<AdminComplaintItem | null>(null);
  const [statusVal, setStatusVal] = useState<'investigating' | 'resolved' | 'dismissed'>('resolved');
  const [noteVal, setNoteVal] = useState('');
  const [refundVal, setRefundVal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    if (filter === 'all') return complaints;
    return complaints.filter((c) => c.status === filter);
  }, [complaints, filter]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!active || saving) return;
    setErrorMsg('');
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/complaints/${active.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          status: statusVal,
          adminNote: noteVal,
          markRefunded: refundVal,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        status?: ComplaintStatus;
        adminResponse?: string | null;
        markRefunded?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not update complaint.');
      } else {
        setComplaints((prev) =>
          prev.map((c) =>
            c.id === active.id
              ? {
                  ...c,
                  status: json.status ?? c.status,
                  adminResponse: json.adminResponse ?? c.adminResponse,
                  bookingPaymentStatus: json.markRefunded ? 'refunded' : c.bookingPaymentStatus,
                }
              : c
          )
        );
        setActive(null);
      }
    } catch {
      setErrorMsg('Network error updating complaint.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('Complaints')} ({complaints.length})
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {t('Review reports, respond to users, and resolve disputes.')}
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
            ['open', 'Open'],
            ['investigating', 'Investigating'],
            ['resolved', 'Resolved'],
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
        {filtered.map((c) => (
          <div
            key={c.id}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-500" />
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {c.subject}
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  #{c.id} · {c.reporterName} ({c.reporterRole})
                  {c.bookingId ? ` · Booking #${c.bookingId} (${c.serviceName ?? ''})` : ''}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${
                  c.status === 'resolved'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : c.status === 'investigating'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                }`}
              >
                {t(c.status === 'resolved' ? 'Resolved' : c.status === 'investigating' ? 'Investigating' : 'Open')}
              </span>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-200">{c.message}</p>

            {c.adminResponse && (
              <div className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
                <strong>{t('Admin Note')}:</strong> {c.adminResponse}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              {c.bookingId ? (
                <Link
                  href={`/bookings/${c.bookingId}`}
                  className="text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
                >
                  {t('View booking')} →
                </Link>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => {
                  setActive(c);
                  setStatusVal(c.status === 'open' ? 'investigating' : 'resolved');
                  setNoteVal(c.adminResponse ?? '');
                  setRefundVal(false);
                }}
                className="inline-flex min-h-[44px] items-center rounded-2xl bg-blue-600 px-4 text-xs font-extrabold text-white hover:bg-blue-700"
              >
                {t('Resolve / Respond')}
              </button>
            </div>
          </div>
        ))}
      </div>

      {active && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                #{active.id} · {active.subject}
              </h2>
              <button
                type="button"
                onClick={() => setActive(null)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 dark:border-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  {t('Status')}
                </label>
                <select
                  value={statusVal}
                  onChange={(e) =>
                    setStatusVal(e.target.value as 'investigating' | 'resolved' | 'dismissed')
                  }
                  className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="investigating">{t('Investigating')}</option>
                  <option value="resolved">{t('Resolved')}</option>
                  <option value="dismissed">{t('Dismissed')}</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  {t('Admin Note')}
                </label>
                <textarea
                  rows={3}
                  value={noteVal}
                  onChange={(e) => setNoteVal(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {active.bookingId && active.bookingPaymentStatus === 'paid' && (
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
                  <input
                    type="checkbox"
                    checked={refundVal}
                    onChange={(e) => setRefundVal(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  <span>
                    {t('Mark associated payment as refunded')} (৳{Math.round(active.bookingPrice ?? 0)})
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-blue-600 px-5 py-3 text-sm font-extrabold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? t('Saving...') : t('Save Decision')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
