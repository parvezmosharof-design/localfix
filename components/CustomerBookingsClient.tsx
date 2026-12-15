'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar, CheckCircle2, KeyRound, Loader2, MapPin, Phone, Plus, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BookingStepper } from './BookingStepper';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

export interface CustomerBookingItem {
  id: number;
  providerId: number;
  serviceId: number;
  bookingDate: string;
  bookingTime: string;
  address: string;
  problemDescription: string | null;
  estimatedPrice: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  startOtp?: string | null;
  isUrgent?: boolean;
  serviceName: string;
  categoryName: string;
  serviceIcon: string;
  providerName: string;
  providerPhone: string | null;
}

export function CustomerBookingsClient({
  initialBookings,
  justBooked,
}: {
  initialBookings: CustomerBookingItem[];
  justBooked: boolean;
}) {
  const { t } = useAppPreferences();
  const [bookings, setBookings] = useState<CustomerBookingItem[]>(initialBookings);
  const [filter, setFilter] = useState<'active' | 'completed' | 'all'>('all');
  const [cancellingId, setCancellingId] = useState<number | null>(null);
  const [toastError, setToastError] = useState<string>('');

  const filtered = useMemo(() => {
    if (filter === 'active') {
      return bookings.filter((b) =>
        b.status === 'pending' || b.status === 'confirmed' || b.status === 'in_progress'
      );
    }
    if (filter === 'completed') {
      return bookings.filter((b) => b.status === 'completed');
    }
    return bookings;
  }, [bookings, filter]);

  async function handleCancel(bookingId: number) {
    if (cancellingId !== null) return;
    setToastError('');
    setCancellingId(bookingId);
    try {
      const res = await fetch(`/api/customer/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ action: 'cancel' }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setToastError(data?.error || 'Could not cancel this booking.');
        setCancellingId(null);
        return;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b))
      );
    } catch {
      setToastError('Network error while cancelling booking.');
    } finally {
      setCancellingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('My Bookings')}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {t('Track booking status or cancel pending requests.')}
          </p>
        </div>

        <Link
          href="/book"
          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-md hover:brightness-110"
        >
          <Plus className="h-4 w-4" />
          <span>{t('+ Book New Service')}</span>
        </Link>
      </div>

      {justBooked && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{t('Booking created! Waiting for provider confirmation.')}</span>
        </div>
      )}

      {toastError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <XCircle className="h-5 w-5 shrink-0" />
          <span>{toastError}</span>
        </div>
      )}

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['all', 'All'],
            ['active', 'Active'],
            ['completed', 'Completed'],
          ] as const
        ).map(([key, label]) => (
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
            {t(label)}
          </button>
        ))}
      </div>

      {/* Booking Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-soft dark:border-slate-800 dark:bg-navy-900">
          <p className="text-base font-bold text-slate-800 dark:text-slate-100">
            {t('No bookings in this view yet.')}
          </p>
          <Link
            href="/book"
            className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white"
          >
            📍 {t('Find Nearby Pro')}
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => (
            <div
              key={b.id}
              className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900"
            >
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-2xl dark:bg-blue-500/20">
                    {b.serviceIcon}
                  </span>
                  <div className="min-w-0">
                    <Link
                      href={`/bookings/${b.id}`}
                      className="text-base font-extrabold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                    >
                      {b.serviceName}
                    </Link>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      #{b.id} · {b.providerName}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {b.bookingDate} · {b.bookingTime}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {b.address}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    ৳{Math.round(b.estimatedPrice)}
                  </div>
                  {b.providerPhone &&
                    (b.status === 'confirmed' ||
                      b.status === 'in_progress' ||
                      b.status === 'completed') && (
                    <a
                      href={`tel:${b.providerPhone}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{b.providerPhone}</span>
                    </a>
                  )}
                </div>
              </div>

              <BookingStepper status={b.status} />

              {b.status === 'confirmed' && b.startOtp && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-200 bg-blue-50/90 px-3.5 py-2.5 dark:border-blue-800/60 dark:bg-blue-950/40">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
                    <KeyRound className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <span>{t('Job Start PIN')}:</span>
                  </div>
                  <span className="rounded-xl bg-white px-3 py-1 font-mono text-base font-extrabold tracking-[0.28em] text-blue-700 shadow-xs dark:bg-slate-900 dark:text-blue-300">
                    {b.startOtp}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <Link
                  href={`/bookings/${b.id}`}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-2xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-extrabold text-blue-700 hover:bg-blue-100 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-300"
                >
                  💬 {t('Details')} / {t('Chat')} / {t('Map')} →
                </Link>

                {b.status === 'pending' && (
                  <button
                    type="button"
                    disabled={cancellingId === b.id}
                    onClick={() => handleCancel(b.id)}
                    className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    {cancellingId === b.id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{t('Cancelling...')}</span>
                      </>
                    ) : (
                      <span>{t('Cancel Booking')}</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
