'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  ShieldCheck,
  Star,
  XCircle,
  Zap,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { UserAvatar } from './UserAvatar';
import type { OpenJobRequestItem } from '@/lib/open-jobs-data';
import type { SessionUser } from '@/lib/schema-types';

export function CustomerOpenJobsTracker({
  user,
  refreshSignal = 0,
  compactEmpty = false,
}: {
  user: SessionUser | null;
  refreshSignal?: number;
  compactEmpty?: boolean;
}) {
  const router = useRouter();
  const { t } = useAppPreferences();

  const [jobs, setJobs] = useState<OpenJobRequestItem[]>([]);
  const [loading, setLoading] = useState<boolean>(user?.role === 'customer');
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [busyCancelId, setBusyCancelId] = useState<number | null>(null);
  const [busyAcceptOfferId, setBusyAcceptOfferId] = useState<number | null>(null);

  const isCustomer = user?.role === 'customer';

  const fetchMine = useCallback(
    async (silent: boolean, signal?: AbortSignal) => {
      if (!isCustomer) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setRefreshing(true);
      }
      try {
        const res = await fetch('/api/open-jobs?scope=mine', {
          credentials: 'same-origin',
          signal,
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          jobs?: OpenJobRequestItem[];
          error?: string;
        } | null;

        if (signal?.aborted) return;

        if (res.ok && data?.ok && Array.isArray(data.jobs)) {
          setJobs(data.jobs);
          setError('');
        } else if (!silent) {
          setError(data?.error || 'Could not load open job requests.');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!silent) {
          setError('Network error while checking open job updates.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isCustomer]
  );

  useEffect(() => {
    if (!isCustomer) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    void fetchMine(false, controller.signal);
    return () => controller.abort();
  }, [fetchMine, isCustomer, refreshSignal]);

  useEffect(() => {
    if (!isCustomer) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void fetchMine(true);
    }, 12_000);

    const handleVisibility = () => {
      if (!document.hidden) {
        void fetchMine(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchMine, isCustomer]);

  async function handleCancelRequest(requestId: number) {
    if (busyCancelId !== null) return;
    setBusyCancelId(requestId);
    setError('');
    try {
      const res = await fetch(`/api/open-jobs/${requestId}/cancel`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not cancel request.');
      } else {
        await fetchMine(false);
      }
    } catch {
      setError('Network error while cancelling request.');
    } finally {
      setBusyCancelId(null);
    }
  }

  async function handleAcceptOffer(requestId: number, offerId: number) {
    if (busyAcceptOfferId !== null) return;
    setBusyAcceptOfferId(offerId);
    setError('');
    try {
      const res = await fetch(`/api/open-jobs/${requestId}/offers/${offerId}/accept`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        bookingId?: number;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.bookingId) {
        setError(data?.error || 'Could not accept offer.');
        await fetchMine(true);
      } else {
        router.push(`/bookings/${data.bookingId}`);
        router.refresh();
      }
    } catch {
      setError('Network error while accepting offer.');
    } finally {
      setBusyAcceptOfferId(null);
    }
  }

  if (!isCustomer) {
    return null;
  }

  const openCount = jobs.filter((j) => j.status === 'open').length;

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-100 text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
            <Radio className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
                {t('My Open Job Requests')}
              </h2>
              {openCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F42A41] dark:bg-rose-500/20 dark:text-rose-300">
                  <span className="live-radar-ping h-2 w-2 rounded-full bg-[#F42A41] text-[#F42A41]" />
                  <span>{openCount} {t('Live')}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Track instant technician matches and incoming counter-offers in real time.')}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchMine(false)}
          disabled={refreshing}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{t('Refresh')}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#006A4E]" />
          <span>{t('Loading open job radar...')}</span>
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-700">
          <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {t('No open job requests yet.')}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('Name your budget and get instant accepts or counter-offers from verified Dhaka technicians.')}
          </p>
          {compactEmpty && (
            <Link
              href="/book?mode=open"
              className="btn-specular mt-4 inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-2.5 text-sm font-bold text-white shadow-sm"
            >
              <span>{t('Post Open Job')}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => {
            const pendingOffers = (job.offers ?? []).filter((o) => o.status === 'pending');

            return (
              <div
                key={job.id}
                className={`rounded-3xl border p-4 transition sm:p-5 ${
                  job.status === 'open'
                    ? 'border-emerald-200 bg-emerald-50/35 dark:border-emerald-800/60 dark:bg-emerald-950/20'
                    : job.status === 'matched'
                      ? 'border-blue-200 bg-blue-50/40 dark:border-blue-800/60 dark:bg-blue-950/20'
                      : 'border-slate-200 bg-slate-50/60 opacity-80 dark:border-slate-800 dark:bg-slate-950/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm dark:bg-slate-900">
                      {job.serviceIcon}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                          {job.serviceName}
                        </h3>
                        {job.status === 'open' && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                            <span className="live-radar-ping h-1.5 w-1.5 rounded-full bg-[#006A4E] text-[#006A4E] dark:bg-emerald-400" />
                            <span>{t('Searching Nearby Pros')}</span>
                          </span>
                        )}
                        {job.status === 'matched' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{t('Matched')}</span>
                          </span>
                        )}
                        {job.status === 'cancelled' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            <XCircle className="h-3.5 w-3.5" />
                            <span>{t('Cancelled')}</span>
                          </span>
                        )}
                        {job.allowInstantAccept && job.status === 'open' && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            <Zap className="h-3 w-3" />
                            <span>{t('Instant Accept ON')}</span>
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
                        {job.description}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#006A4E] dark:text-emerald-400" />
                          {job.area} — {job.address}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5" />
                          {job.preferredDate} · {job.preferredTime}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:flex-col sm:items-end">
                    <div className="rounded-2xl bg-white px-3.5 py-1.5 text-right shadow-sm dark:bg-slate-900">
                      <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        {t('Your Budget')}
                      </div>
                      <div className="text-lg font-extrabold text-[#006A4E] dark:text-emerald-400">
                        ৳{job.budgetBdt}
                      </div>
                    </div>
                    {job.status === 'open' && (
                      <button
                        type="button"
                        disabled={busyCancelId === job.id}
                        onClick={() => handleCancelRequest(job.id)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-60 dark:border-rose-800/60 dark:bg-slate-900 dark:text-rose-300"
                      >
                        {busyCancelId === job.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" />
                        )}
                        <span>{t('Cancel Request')}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Matched Celebration Card */}
                {job.status === 'matched' && job.matchedBookingId && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm dark:border-emerald-800/60 dark:bg-slate-900">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                        <CheckCircle2 className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                          {t('Technician matched!')}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {t('Your booking is confirmed. View your 4-digit Job Start PIN and live map.')}
                        </div>
                      </div>
                    </div>

                    <Link
                      href={`/bookings/${job.matchedBookingId}`}
                      className="btn-specular inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-4 py-2 text-sm font-extrabold text-white shadow-sm"
                    >
                      <span>{t('Open Booking & Start PIN')}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                )}

                {/* Live Incoming Counter-Offers */}
                {job.status === 'open' && (
                  <div className="mt-4 space-y-2.5 border-t border-slate-200/80 pt-3.5 dark:border-slate-800">
                    <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                      <span>
                        {t('Incoming Offers')} ({pendingOffers.length})
                      </span>
                    </div>

                    {pendingOffers.length === 0 ? (
                      <div className="flex items-center gap-2 rounded-2xl border border-dashed border-emerald-200 bg-white/80 px-4 py-3 text-xs font-semibold text-slate-600 dark:border-emerald-800/50 dark:bg-slate-900/70 dark:text-slate-300">
                        <span className="live-radar-ping h-2 w-2 shrink-0 rounded-full bg-[#F42A41] text-[#F42A41]" />
                        <span>
                          {t('Broadcasting to nearby verified pros... Offers or instant match will appear here.')}
                        </span>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {pendingOffers.map((offer) => {
                          const diff = offer.offeredPriceBdt - job.budgetBdt;
                          return (
                            <div
                              key={offer.id}
                              className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:flex-row sm:items-center"
                            >
                              <div className="flex items-start gap-3">
                                <UserAvatar
                                  name={offer.providerName}
                                  avatarUrl={offer.providerAvatarUrl}
                                  size="md"
                                />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                                      {offer.providerName}
                                    </span>
                                    {offer.isSkillVerified && (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                                        <ShieldCheck className="h-3 w-3" />
                                        <span>{t('NID & Skill Verified')}</span>
                                      </span>
                                    )}
                                  </div>

                                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                                      <Star className="h-3.5 w-3.5 fill-current" />
                                      {offer.rating > 0
                                        ? `${offer.rating.toFixed(1)} (${offer.reviewCount})`
                                        : t('New pro')}
                                    </span>
                                    <span>
                                      • {offer.completedCount} {t('jobs done')}
                                    </span>
                                    <span className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400">
                                      <Clock className="h-3.5 w-3.5" />
                                      ~{offer.etaMinutes} {t('min ETA')}
                                    </span>
                                  </div>

                                  {offer.note && (
                                    <p className="mt-1.5 rounded-xl bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                      “{offer.note}”
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                                <div className="text-left sm:text-right">
                                  <div className="text-lg font-extrabold text-[#006A4E] dark:text-emerald-400">
                                    ৳{offer.offeredPriceBdt}
                                  </div>
                                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                    {diff === 0
                                      ? t('Matches your budget')
                                      : diff > 0
                                        ? `+৳${diff} ${t('above budget')}`
                                        : `-৳${Math.abs(diff)} ${t('below budget')}`}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={busyAcceptOfferId !== null}
                                  onClick={() => handleAcceptOffer(job.id, offer.id)}
                                  className="btn-specular inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-4 py-2 text-xs font-extrabold text-white shadow-sm disabled:opacity-60"
                                >
                                  {busyAcceptOfferId === offer.id ? (
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="h-4 w-4" />
                                  )}
                                  <span>{t('Accept Offer')}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
