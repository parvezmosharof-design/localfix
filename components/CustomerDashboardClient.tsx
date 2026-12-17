'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Calendar, KeyRound, MapPin, Plus, Star } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BookingStepper } from './BookingStepper';
import { CustomerOpenJobsTracker } from './CustomerOpenJobsTracker';
import type { BookingStatus, SessionUser } from '@/lib/schema-types';

export interface ActiveBookingHighlight {
  id: number;
  serviceName: string;
  serviceIcon: string;
  providerName: string;
  bookingDate: string;
  bookingTime: string;
  estimatedPrice: number;
  status: BookingStatus;
  address: string;
  startOtp?: string | null;
  isUrgent?: boolean;
}

export interface SavedProSummary {
  providerId: number;
  name: string;
  area: string;
  isOnline: boolean;
  rating: number;
  minPrice: number | null;
}

export function CustomerDashboardClient({
  user,
  stats,
  activeBooking,
  savedPros,
}: {
  user: SessionUser;
  stats: {
    total: number;
    active: number;
    completed: number;
    saved: number;
  };
  activeBooking: ActiveBookingHighlight | null;
  savedPros: SavedProSummary[];
}) {
  const { t } = useAppPreferences();
  const firstName = user.name.split(' ')[0];

  const statTiles = [
    {
      label: 'Total Bookings',
      value: stats.total,
      style:
        'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-200',
    },
    {
      label: 'Active Now',
      value: stats.active,
      style:
        'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200',
    },
    {
      label: 'Completed Jobs',
      value: stats.completed,
      style:
        'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200',
    },
    {
      label: 'Saved Pros',
      value: stats.saved,
      style:
        'border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-800/50 dark:bg-indigo-950/40 dark:text-indigo-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Primary +Book CTA */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('Customer Dashboard')} · {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {t('Manage your home service requests and re-book trusted pros.')}
          </p>
        </div>
        <Link
          href="/book"
          className="btn-specular inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-3 text-sm font-extrabold text-white shadow-md"
        >
          <Plus className="h-4 w-4" />
          <span>{t('+ Book New Service')}</span>
        </Link>
      </div>

      {/* Compact Colorful Stat Pills */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {statTiles.map((s) => (
          <div key={s.label} className={`card-hover-lift rounded-2xl border p-4 shadow-sm ${s.style}`}>
            <div className="text-2xl font-extrabold">{s.value}</div>
            <div className="mt-0.5 text-xs font-semibold opacity-85">{t(s.label)}</div>
          </div>
        ))}
      </div>

      {/* Highlighted Active Booking + Visual Progress Stepper */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {t('Active Booking')}
          </h2>
          <Link
            href="/customer/bookings"
            className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
          >
            <span>{t('View all bookings')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {activeBooking ? (
          <div className="space-y-4">
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-2xl dark:bg-blue-500/20">
                  {activeBooking.serviceIcon}
                </span>
                <div>
                  <Link
                    href={`/bookings/${activeBooking.id}`}
                    className="font-extrabold text-slate-900 hover:text-blue-600 dark:text-white dark:hover:text-blue-400"
                  >
                    {activeBooking.serviceName}
                  </Link>
                  <div className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {activeBooking.providerName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {activeBooking.bookingDate} · {activeBooking.bookingTime}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {activeBooking.address}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                  ৳{Math.round(activeBooking.estimatedPrice)}
                </div>
                <Link
                  href={`/bookings/${activeBooking.id}`}
                  className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {t('Details')} →
                </Link>
              </div>
            </div>

            <BookingStepper status={activeBooking.status} />

            {activeBooking.status === 'confirmed' && activeBooking.startOtp && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 px-4 py-3 dark:border-blue-800/60 dark:bg-blue-950/40">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                    <KeyRound className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wide text-blue-900 dark:text-blue-200">
                      {t('Job Start PIN')}
                    </div>
                    <p className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                      {t('Share this PIN with the technician when they arrive.')}
                    </p>
                  </div>
                </div>
                <span className="rounded-2xl bg-white px-4 py-1.5 font-mono text-xl font-extrabold tracking-[0.3em] text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-300">
                  {activeBooking.startOtp}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-700">
            <p className="font-bold text-slate-800 dark:text-slate-100">
              {t('No active bookings right now.')}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('Book a pro in 2 taps using the live map.')}
            </p>
            <Link
              href="/book"
              className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
            >
              📍 {t('Find Nearby Pro')}
            </Link>
          </div>
        )}
      </section>

      {/* Live Open Job Radar Requests */}
      <CustomerOpenJobsTracker user={user} compactEmpty />

      {/* Saved Pros Quick Re-Book Row */}
      {savedPros.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {t('Saved Pros')}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {savedPros.map((pro) => (
              <div
                key={pro.providerId}
                className="card-hover-lift flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-navy-900"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                      {pro.name}
                    </span>
                    {pro.isOnline && (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" title={t('Online')} />
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-0.5 text-amber-500">
                      <Star className="h-3 w-3 fill-current" />
                      {pro.rating > 0 ? pro.rating.toFixed(1) : t('New pro')}
                    </span>
                    <span className="truncate">{pro.area}</span>
                  </div>
                </div>
                <Link
                  href={`/book?provider=${pro.providerId}`}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  {t('Re-book')}
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
