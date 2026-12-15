'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  XCircle,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BookingStepper } from './BookingStepper';
import { ProblemPhotoPreview } from './ProblemPhotoPreview';
import { StartJobPinModal } from './StartJobPinModal';
import type { BookingStatus } from '@/lib/schema-types';

export interface ProviderBookingListItem {
  id: number;
  bookingDate: string;
  bookingTime: string;
  address: string;
  problemDescription: string | null;
  problemPhotoUrl?: string | null;
  isUrgent?: boolean;
  requiresOtp?: boolean;
  estimatedPrice: number;
  status: BookingStatus;
  paymentStatus: string;
  providerNote: string | null;
  serviceName: string;
  serviceIcon: string;
  categoryName: string;
  durationMinutes: number;
  customerName: string;
  customerPhone: string | null;
  distanceKm: number | null;
}

export function ProviderBookingsClient({
  initialBookings,
  initialFilter,
}: {
  initialBookings: ProviderBookingListItem[];
  initialFilter: 'pending' | 'active' | 'completed' | 'all';
}) {
  const { t } = useAppPreferences();
  const [bookings, setBookings] = useState<ProviderBookingListItem[]>(initialBookings);
  const [filter, setFilter] = useState<'pending' | 'active' | 'completed' | 'all'>(initialFilter);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string>('');
  const [pinModalJob, setPinModalJob] = useState<ProviderBookingListItem | null>(null);
  const [pinModalError, setPinModalError] = useState<string>('');

  const counts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let completed = 0;
    for (const b of bookings) {
      if (b.status === 'pending') pending++;
      else if (b.status === 'confirmed' || b.status === 'in_progress') active++;
      else if (b.status === 'completed') completed++;
    }
    return { all: bookings.length, pending, active, completed };
  }, [bookings]);

  const filtered = useMemo(() => {
    if (filter === 'pending') return bookings.filter((b) => b.status === 'pending');
    if (filter === 'active')
      return bookings.filter((b) => b.status === 'confirmed' || b.status === 'in_progress');
    if (filter === 'completed') return bookings.filter((b) => b.status === 'completed');
    return bookings;
  }, [bookings, filter]);

  async function refreshList() {
    const res = await fetch('/api/provider/bookings', { credentials: 'same-origin' });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      bookings?: ProviderBookingListItem[];
    } | null;
    if (res.ok && data?.ok && Array.isArray(data.bookings)) {
      setBookings(data.bookings);
    }
  }

  async function handleAction(
    id: number,
    action: 'accept' | 'decline' | 'start' | 'complete',
    otp?: string
  ) {
    if (busyId !== null) return;
    setError('');
    setPinModalError('');
    setBusyId(id);
    try {
      const res = await fetch(`/api/provider/bookings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(otp ? { action, otp } : { action }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        const msg = json?.error || 'Could not update booking.';
        if (action === 'start' && pinModalJob?.id === id) {
          setPinModalError(msg);
        } else {
          setError(msg);
        }
      } else {
        setPinModalJob(null);
        await refreshList();
      }
    } catch {
      const netMsg = 'Network error while updating booking.';
      if (action === 'start' && pinModalJob?.id === id) {
        setPinModalError(netMsg);
      } else {
        setError(netMsg);
      }
    } finally {
      setBusyId(null);
    }
  }

  function handleStartClick(job: ProviderBookingListItem) {
    if (job.requiresOtp) {
      setPinModalError('');
      setPinModalJob(job);
      return;
    }
    void handleAction(job.id, 'start');
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('Jobs')} ({counts.all})
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {t('Accept incoming requests and update active jobs with one tap.')}
          </p>
        </div>
        <Link
          href="/provider"
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          ← {t('Dashboard')}
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['pending', 'Incoming', counts.pending],
            ['active', 'Active', counts.active],
            ['completed', 'Completed', counts.completed],
            ['all', 'All', counts.all],
          ] as const
        ).map(([key, label, cnt]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`min-h-[42px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
              filter === key
                ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
            }`}
          >
            {t(label)} ({cnt})
          </button>
        ))}
      </div>

      {/* Stacked Mobile-Friendly Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-soft dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
          {t('No jobs in this filter yet.')}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((job) => {
            const isIncoming = job.status === 'pending';
            const isActive = job.status === 'confirmed' || job.status === 'in_progress';
            return (
              <div
                key={job.id}
                className={`space-y-4 rounded-3xl border border-l-4 bg-white p-4 shadow-soft dark:bg-navy-900 sm:p-5 ${
                  isIncoming
                    ? 'border-amber-200 border-l-amber-500 dark:border-amber-800/50 dark:border-l-amber-500'
                    : isActive
                      ? 'border-slate-200 border-l-emerald-500 dark:border-slate-800 dark:border-l-emerald-500'
                      : 'border-slate-200 border-l-blue-500 dark:border-slate-800 dark:border-l-blue-500'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-2xl dark:bg-slate-800">
                      {job.serviceIcon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/bookings/${job.id}`}
                          className="text-base font-extrabold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                        >
                          {job.serviceName}
                        </Link>
                        {job.isUrgent && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-900 dark:bg-amber-500/20 dark:text-amber-300">
                            ⚡ {t('Urgent')}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                        #{job.id} · {job.customerName} · {job.bookingDate} · {job.bookingTime}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          {job.address}
                        </span>
                        {job.distanceKm !== null && (
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 font-bold text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                            {job.distanceKm.toFixed(1)} {t('km away')}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-sm font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    ৳{Math.round(job.estimatedPrice)}
                  </span>
                </div>

                <BookingStepper status={job.status} />

                {job.status === 'pending' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={busyId === job.id}
                      onClick={() => handleAction(job.id, 'accept')}
                      className="inline-flex min-h-[50px] items-center justify-center rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busyId === job.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        `✓ ${t('Accept')}`
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === job.id}
                      onClick={() => handleAction(job.id, 'decline')}
                      className="inline-flex min-h-[50px] items-center justify-center rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      {`✕ ${t('Decline')}`}
                    </button>
                  </div>
                )}

                {job.status === 'confirmed' && (
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => handleStartClick(job)}
                    className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
                  >
                    {busyId === job.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      `🚀 ${t('On the Way')} / ${t('Start Job')}`
                    )}
                  </button>
                )}

                {job.status === 'in_progress' && (
                  <button
                    type="button"
                    disabled={busyId === job.id}
                    onClick={() => handleAction(job.id, 'complete')}
                    className="inline-flex min-h-[50px] w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
                  >
                    {busyJobLoader(busyId === job.id)}
                    <span>{t('Mark Done')}</span>
                  </button>
                )}

                {isActive && (
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={job.customerPhone ? `tel:${job.customerPhone}` : `/bookings/${job.id}#inbox`}
                      className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-xs font-extrabold text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Phone className="h-4 w-4" />
                      <span>{t('Call')}</span>
                    </a>
                    <Link
                      href={`/bookings/${job.id}#inbox`}
                      className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-blue-200 bg-blue-50 text-xs font-extrabold text-blue-800 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-300"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>{t('Chat')}</span>
                    </Link>
                    <Link
                      href={`/bookings/${job.id}#live-map`}
                      className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-violet-200 bg-violet-50 text-xs font-extrabold text-violet-800 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-300"
                    >
                      <MapPin className="h-4 w-4" />
                      <span>{t('Map')}</span>
                    </Link>
                  </div>
                )}

                <details className="text-xs text-slate-500 dark:text-slate-400">
                  <summary className="cursor-pointer font-bold text-blue-600 dark:text-blue-400">
                    {t('More details')} ▾
                  </summary>
                  <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                    {job.problemDescription && (
                      <p>
                        <strong>Note:</strong> {job.problemDescription}
                      </p>
                    )}
                    {job.problemPhotoUrl && (
                      <div className="pt-1">
                        <ProblemPhotoPreview photoUrl={job.problemPhotoUrl} compact />
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span>~{job.durationMinutes} min</span>
                      <Link
                        href={`/bookings/${job.id}`}
                        className="font-bold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        {t('Details')} →
                      </Link>
                    </div>
                  </div>
                </details>
              </div>
            );
          })}
        </div>
      )}
      {pinModalJob && (
        <StartJobPinModal
          bookingId={pinModalJob.id}
          customerName={pinModalJob.customerName}
          serviceName={pinModalJob.serviceName}
          busy={busyId === pinModalJob.id}
          error={pinModalError}
          onClose={() => {
            if (busyId === null) {
              setPinModalJob(null);
              setPinModalError('');
            }
          }}
          onSubmit={(otp) => handleAction(pinModalJob.id, 'start', otp)}
        />
      )}
    </div>
  );
}

function busyJobLoader(busy: boolean) {
  return busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />;
}
