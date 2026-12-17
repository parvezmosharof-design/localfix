'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  Radio,
  RefreshCw,
  Send,
  Zap,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { OpenJobsRadarMapDynamic } from './OpenJobsRadarMapDynamic';
import { DHAKA_CENTER } from '@/lib/locations';
import type { NearbyOpenJobsResult, OpenJobRequestItem } from '@/lib/open-jobs-data';

export function ProviderOpenJobsRadar({
  isOnline,
  verificationStatus,
  gpsSignal,
}: {
  isOnline: boolean;
  verificationStatus: string;
  gpsSignal: { lat?: number; lng?: number; tick: number };
}) {
  const router = useRouter();
  const { t } = useAppPreferences();

  const [radar, setRadar] = useState<NearbyOpenJobsResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);

  const [busyAcceptId, setBusyAcceptId] = useState<number | null>(null);
  const [offerDrawerJobId, setOfferDrawerJobId] = useState<number | null>(null);
  const [offerPrice, setOfferPrice] = useState<string>('');
  const [offerEta, setOfferEta] = useState<string>('30');
  const [offerNote, setOfferNote] = useState<string>('');
  const [busyOfferId, setBusyOfferId] = useState<number | null>(null);

  const fetchRadar = useCallback(
    async (silent: boolean, signal?: AbortSignal) => {
      if (!silent) {
        setRefreshing(true);
      }
      try {
        const qs = new URLSearchParams({ scope: 'nearby' });
        if (gpsSignal.lat !== undefined && gpsSignal.lng !== undefined) {
          qs.set('lat', String(gpsSignal.lat));
          qs.set('lng', String(gpsSignal.lng));
        }

        const res = await fetch(`/api/open-jobs?${qs.toString()}`, {
          credentials: 'same-origin',
          signal,
        });
        const data = (await res.json().catch(() => null)) as
          | ({ ok?: boolean; error?: string } & Partial<NearbyOpenJobsResult>)
          | null;

        if (signal?.aborted) return;

        if (res.ok && data?.ok && Array.isArray(data.jobs)) {
          setRadar({
            providerId: data.providerId ?? 0,
            providerLat: data.providerLat ?? DHAKA_CENTER.lat,
            providerLng: data.providerLng ?? DHAKA_CENTER.lng,
            providerArea: data.providerArea ?? 'Dhaka',
            isOnline: Boolean(data.isOnline),
            verificationStatus: data.verificationStatus ?? verificationStatus,
            jobs: data.jobs,
          });
          setError('');
        } else if (!silent) {
          setError(data?.error || 'Could not load nearby open jobs.');
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!silent) {
          setError('Network error while checking nearby open jobs.');
        }
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [gpsSignal.lat, gpsSignal.lng, verificationStatus]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchRadar(false, controller.signal);
    return () => controller.abort();
  }, [fetchRadar, gpsSignal.tick]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void fetchRadar(true);
    }, 12_000);

    const handleVisibility = () => {
      if (!document.hidden) {
        void fetchRadar(true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchRadar]);

  function openOfferEditor(job: OpenJobRequestItem) {
    if (offerDrawerJobId === job.id) {
      setOfferDrawerJobId(null);
      return;
    }
    setSelectedJobId(job.id);
    setOfferDrawerJobId(job.id);
    setOfferPrice(String(job.myOffer?.offeredPriceBdt ?? job.budgetBdt + 100));
    setOfferEta(String(job.myOffer?.etaMinutes ?? 30));
    setOfferNote(job.myOffer?.note ?? '');
    setError('');
  }

  async function handleInstantAccept(job: OpenJobRequestItem) {
    if (busyAcceptId !== null) return;
    setBusyAcceptId(job.id);
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/open-jobs/${job.id}/accept`, {
        method: 'POST',
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        bookingId?: number;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.bookingId) {
        setError(data?.error || 'Could not accept this open job.');
        await fetchRadar(true);
      } else {
        setSuccessMsg(t('Open job accepted! Opening booking...'));
        router.push(`/bookings/${data.bookingId}`);
        router.refresh();
      }
    } catch {
      setError('Network error while accepting open job.');
    } finally {
      setBusyAcceptId(null);
    }
  }

  async function handleSendOffer(e: React.FormEvent, jobId: number) {
    e.preventDefault();
    if (busyOfferId !== null) return;

    const priceNum = Math.round(Number(offerPrice));
    const etaNum = Math.round(Number(offerEta));

    setBusyOfferId(jobId);
    setError('');
    setSuccessMsg('');
    try {
      const res = await fetch(`/api/open-jobs/${jobId}/offers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          offeredPriceBdt: priceNum,
          etaMinutes: etaNum,
          note: offerNote,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not send counter-offer.');
      } else {
        setOfferDrawerJobId(null);
        setSuccessMsg(t('Counter-offer sent! The customer can accept it in real time.'));
        await fetchRadar(false);
      }
    } catch {
      setError('Network error while sending offer.');
    } finally {
      setBusyOfferId(null);
    }
  }

  const jobs = radar?.jobs ?? [];
  const providerCoords = {
    lat: radar?.providerLat ?? gpsSignal.lat ?? DHAKA_CENTER.lat,
    lng: radar?.providerLng ?? gpsSignal.lng ?? DHAKA_CENTER.lng,
  };
  const isVerified = verificationStatus === 'verified';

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
                📡 {t('Live Nearby Job Radar')}
              </h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-extrabold text-[#F42A41] dark:bg-rose-500/20 dark:text-rose-300">
                <span className="live-radar-ping h-2 w-2 rounded-full bg-[#F42A41] text-[#F42A41]" />
                <span>{jobs.length} {t('Open')}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('Claim jobs at customer budgets or send quick counter-offers.')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
              {t('Go Online above for live alerts')}
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchRadar(false)}
            disabled={refreshing}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{t('Refresh')}</span>
          </button>
        </div>
      </div>

      {!isVerified && (
        <div className="mb-4 flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{t('Admin skill verification is required before claiming open jobs or sending offers.')}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#006A4E] dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-[#006A4E]" />
          <span>{t('Scanning nearby open jobs...')}</span>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <OpenJobsRadarMapDynamic
              providerCoords={providerCoords}
              jobs={jobs}
              selectedJobId={selectedJobId}
              onSelectJob={(id) => setSelectedJobId(id)}
            />
          </div>

          <div className="space-y-3 lg:col-span-6">
            {jobs.length === 0 ? (
              <div className="flex h-full min-h-[220px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 p-6 text-center dark:border-slate-700">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {t('No open job requests nearby right now.')}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {t('New customer budget posts automatically appear here every 12 seconds.')}
                </p>
              </div>
            ) : (
              <div className="max-h-[420px] space-y-3 overflow-y-auto pr-0.5">
                {jobs.map((job) => {
                  const isSelected = job.id === selectedJobId;
                  const isEditingOffer = offerDrawerJobId === job.id;

                  return (
                    <div
                      key={job.id}
                      onClick={() => setSelectedJobId(job.id)}
                      className={`rounded-2xl border p-4 transition ${
                        isSelected
                          ? 'border-[#006A4E] bg-emerald-50/40 ring-2 ring-emerald-500/20 dark:border-emerald-400 dark:bg-emerald-950/25'
                          : 'border-slate-200 bg-slate-50/70 hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-xl shadow-sm dark:bg-slate-900">
                            {job.serviceIcon}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                                {job.serviceName}
                              </h3>
                              {job.distanceKm !== undefined && (
                                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                                  {job.distanceKm.toFixed(1)} {t('km away')}
                                </span>
                              )}
                              {job.myOffer && job.myOffer.status === 'pending' && (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-extrabold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
                                  {t('Offer Sent')}: ৳{job.myOffer.offeredPriceBdt}
                                </span>
                              )}
                            </div>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="h-3 w-3 text-[#006A4E] dark:text-emerald-400" />
                                {job.area}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="h-3 w-3" />
                                {job.preferredDate} · {job.preferredTime}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-sm font-extrabold text-[#006A4E] dark:bg-emerald-500/20 dark:text-emerald-300">
                            ৳{job.budgetBdt}
                          </span>
                          <div className="mt-0.5 text-[10px] font-semibold text-slate-400">
                            {t('Base')}: ৳{job.basePriceBdt}
                          </div>
                        </div>
                      </div>

                      <p className="mt-2 text-xs text-slate-700 dark:text-slate-200">
                        {job.description}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {job.customerName} · {job.address}
                      </p>

                      {/* Primary Action Buttons */}
                      <div
                        className="mt-3 flex flex-wrap gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {job.allowInstantAccept ? (
                          <button
                            type="button"
                            disabled={!isVerified || busyAcceptId !== null}
                            onClick={() => handleInstantAccept(job)}
                            className="btn-specular inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-3.5 text-xs font-extrabold text-white shadow-sm disabled:opacity-55"
                          >
                            {busyAcceptId === job.id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Zap className="h-4 w-4" />
                            )}
                            <span>
                              {t('Accept at')} ৳{job.budgetBdt}
                            </span>
                          </button>
                        ) : (
                          <span className="inline-flex min-h-[44px] items-center rounded-xl border border-amber-200 bg-amber-50 px-3 text-[11px] font-bold text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200">
                            {t('Offers Only')}
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={!isVerified}
                          onClick={() => openOfferEditor(job)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-extrabold text-slate-800 hover:bg-slate-100 disabled:opacity-55 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                        >
                          <Send className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          <span>
                            {job.myOffer && job.myOffer.status === 'pending'
                              ? t('Update Offer')
                              : t('Send Offer / Knock')}
                          </span>
                        </button>
                      </div>

                      {/* Inline Counter-Offer Drawer */}
                      {isEditingOffer && (
                        <form
                          onSubmit={(e) => handleSendOffer(e, job.id)}
                          onClick={(e) => e.stopPropagation()}
                          className="mt-3 space-y-2.5 rounded-2xl border border-blue-200 bg-white p-3.5 dark:border-blue-800/60 dark:bg-slate-900"
                        >
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                {t('Your Offer (৳)')}
                              </label>
                              <input
                                type="number"
                                min={100}
                                max={100000}
                                required
                                value={offerPrice}
                                onChange={(e) => setOfferPrice(e.target.value)}
                                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-base font-extrabold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" />
                                  {t('ETA (minutes)')}
                                </span>
                              </label>
                              <input
                                type="number"
                                min={5}
                                max={480}
                                required
                                value={offerEta}
                                onChange={(e) => setOfferEta(e.target.value)}
                                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-base font-extrabold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>
                          </div>

                          <div>
                            <input
                              type="text"
                              maxLength={400}
                              value={offerNote}
                              onChange={(e) => setOfferNote(e.target.value)}
                              placeholder={t('Short note (e.g., I am nearby and carry genuine spare parts)...')}
                              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="submit"
                              disabled={busyOfferId === job.id}
                              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-60"
                            >
                              {busyOfferId === job.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Send className="h-3.5 w-3.5" />
                              )}
                              <span>{t('Submit Offer')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setOfferDrawerJobId(null)}
                              className="min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-xs font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              {t('Cancel')}
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
