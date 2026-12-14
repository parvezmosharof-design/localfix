'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Calendar, Loader2, MapPin, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

export interface AdminBookingItem {
  id: number;
  bookingDate: string;
  bookingTime: string;
  address: string;
  estimatedPrice: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  serviceName: string;
  serviceIcon: string;
  customerName: string;
  providerName: string;
}

const ALL_STATUSES: BookingStatus[] = [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'rejected',
];

export function AdminBookingsClient({
  initialBookings,
}: {
  initialBookings: AdminBookingItem[];
}) {
  const { t } = useAppPreferences();
  const [bookings, setBookings] = useState<AdminBookingItem[]>(initialBookings);
  const [filter, setFilter] = useState<'all' | 'pending' | 'active' | 'completed'>('all');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const filtered = useMemo(() => {
    if (filter === 'pending') return bookings.filter((b) => b.status === 'pending');
    if (filter === 'active')
      return bookings.filter((b) => b.status === 'confirmed' || b.status === 'in_progress');
    if (filter === 'completed') return bookings.filter((b) => b.status === 'completed');
    return bookings;
  }, [bookings, filter]);

  async function handleStatusChange(bookingId: number, status: BookingStatus) {
    if (busyId !== null) return;
    setErrorMsg('');
    setBusyId(bookingId);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ status }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not override status.');
      } else {
        setBookings((prev) => prev.map((b) => (b.id === bookingId ? { ...b, status } : b)));
      }
    } catch {
      setErrorMsg('Network error updating booking.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('Bookings')} ({bookings.length})
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {t('Inspect bookings or adjust status if needed.')}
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
            ['active', 'Active'],
            ['completed', 'Completed'],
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
        {filtered.map((b) => (
          <div
            key={b.id}
            className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center sm:p-5"
          >
            <div className="flex items-start gap-3">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-xl dark:bg-blue-500/20">
                {b.serviceIcon}
              </span>
              <div>
                <Link
                  href={`/bookings/${b.id}`}
                  className="text-base font-extrabold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                >
                  #{b.id} · {b.serviceName}
                </Link>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {b.customerName} → {b.providerName} · ৳{Math.round(b.estimatedPrice)}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {b.bookingDate} {b.bookingTime}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {b.address}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <select
                  aria-label={`Change status for booking ${b.id}`}
                  disabled={busyId === b.id}
                  value={b.status}
                  onChange={(e) => handleStatusChange(b.id, e.target.value as BookingStatus)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {ALL_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st.replace('_', ' ')}
                    </option>
                  ))}
                </select>
                {busyId === b.id && (
                  <Loader2 className="absolute -right-5 top-3 h-4 w-4 animate-spin text-blue-600" />
                )}
              </div>

              <Link
                href={`/bookings/${b.id}`}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-blue-200 bg-blue-50 px-3.5 text-xs font-bold text-blue-700 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-300"
              >
                {t('Details')} →
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
