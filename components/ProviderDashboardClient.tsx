'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Loader2,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Power,
  ShieldCheck,
  Wallet,
  Wrench,
  XCircle,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { BookingStepper } from './BookingStepper';
import { ProblemPhotoPreview } from './ProblemPhotoPreview';
import { ProviderOpenJobsRadar } from './ProviderOpenJobsRadar';
import { StartJobPinModal } from './StartJobPinModal';
import type {
  ProviderDashboardData,
  ProviderJobCardItem,
} from '@/lib/provider-dashboard-data';
import type { SessionUser } from '@/lib/schema-types';

export type { ProviderDashboardData, ProviderJobCardItem };

export function ProviderDashboardClient({
  user,
  initialData,
}: {
  user: SessionUser;
  initialData: ProviderDashboardData;
}) {
  const { t } = useAppPreferences();
  const [data, setData] = useState<ProviderDashboardData>(initialData);
  const [updatingStatus, setUpdatingStatus] = useState<boolean>(false);
  const [statusFeedback, setStatusFeedback] = useState<string>('');
  const [busyJobId, setBusyJobId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string>('');
  const [earningsOpen, setEarningsOpen] = useState<boolean>(false);
  const [pinModalJob, setPinModalJob] = useState<ProviderJobCardItem | null>(null);
  const [pinModalError, setPinModalError] = useState<string>('');
  const [gpsSignal, setGpsSignal] = useState<{ lat?: number; lng?: number; tick: number }>({
    tick: 0,
  });

  const { profile, stats, earnings, incoming, activeJobs } = data;
  const firstName = user.name.split(' ')[0];

  async function refreshDashboard() {
    const res = await fetch('/api/provider/dashboard', { credentials: 'same-origin' });
    const json = (await res.json().catch(() => null)) as
      | ({ ok?: boolean } & ProviderDashboardData)
      | null;
    if (res.ok && json?.ok) {
      setData({
        profile: json.profile,
        stats: json.stats,
        earnings: json.earnings,
        incoming: json.incoming,
        activeJobs: json.activeJobs,
      });
    }
  }

  async function sendOnlineState(nextOnline: boolean, lat?: number, lng?: number) {
    setUpdatingStatus(true);
    try {
      const res = await fetch('/api/provider/live-status', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          isOnline: nextOnline,
          latitude: lat,
          longitude: lng,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        isOnline?: boolean;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok) {
        setStatusFeedback(json?.error || 'Could not update online status.');
      } else {
        setData((prev) => ({
          ...prev,
          profile: { ...prev.profile, isOnline: Boolean(json.isOnline) },
        }));
        setGpsSignal((prev) => ({
          lat: lat ?? prev.lat,
          lng: lng ?? prev.lng,
          tick: prev.tick + 1,
        }));
        setStatusFeedback(
          lat !== undefined
            ? t('GPS location updated!')
            : json.isOnline
              ? t('Online — Receiving Jobs')
              : t('Offline — Tap to Go Online')
        );
      }
    } catch {
      setStatusFeedback('Network error. Please retry.');
    } finally {
      setUpdatingStatus(false);
    }
  }

  function handleLiveToggle(wantOnline: boolean, gpsOnly = false) {
    if (updatingStatus) return;
    setStatusFeedback('');
    if (!wantOnline && !gpsOnly) {
      void sendOnlineState(false);
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      setUpdatingStatus(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void sendOnlineState(true, pos.coords.latitude, pos.coords.longitude);
        },
        () => {
          // Graceful fallback: go online cleanly even when browser GPS is denied.
          void sendOnlineState(true);
        },
        { enableHighAccuracy: true, timeout: 6500, maximumAge: 60000 }
      );
    } else {
      void sendOnlineState(true);
    }
  }

  async function handleJobAction(
    bookingId: number,
    action: 'accept' | 'decline' | 'start' | 'complete',
    otp?: string
  ) {
    if (busyJobId !== null) return;
    setActionError('');
    setPinModalError('');
    setBusyJobId(bookingId);
    try {
      const res = await fetch(`/api/provider/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(otp ? { action, otp } : { action }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        const msg = json?.error || 'Could not update this job.';
        if (action === 'start' && pinModalJob?.id === bookingId) {
          setPinModalError(msg);
        } else {
          setActionError(msg);
        }
      } else {
        setPinModalJob(null);
        await refreshDashboard();
      }
    } catch {
      const netMsg = 'Network error while updating job.';
      if (action === 'start' && pinModalJob?.id === bookingId) {
        setPinModalError(netMsg);
      } else {
        setActionError(netMsg);
      }
    } finally {
      setBusyJobId(null);
    }
  }

  function handleStartJobClick(job: ProviderJobCardItem) {
    if (job.requiresOtp) {
      setPinModalError('');
      setPinModalJob(job);
      return;
    }
    void handleJobAction(job.id, 'start');
  }

  const statStrip = [
    {
      label: 'New requests',
      value: stats.pending,
      href: '/provider/bookings?filter=pending',
      cls: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200',
    },
    {
      label: 'Active',
      value: stats.active,
      href: '/provider/bookings?filter=active',
      cls: 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-200',
    },
    {
      label: 'Done',
      value: stats.completed,
      href: '/provider/bookings?filter=completed',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200',
    },
    {
      label: 'Earned',
      value: `৳${Math.round(stats.earned)}`,
      href: '/provider/bookings?filter=completed',
      cls: 'border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-800/50 dark:bg-indigo-950/40 dark:text-indigo-200',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Verification Notice */}
      {profile.verificationStatus !== 'verified' && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs font-bold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {t('Verification Status')}: {t(profile.verificationStatus === 'rejected' ? 'Rejected' : 'Pending')}.{' '}
            {profile.rejectionReason || t('Customers see you once an admin approves your profile.')}
          </span>
        </div>
      )}

      {/* Giant Pathao-Rider / bKash Online/Offline Banner */}
      <section
        className={`rounded-3xl border-2 p-5 shadow-soft transition-colors sm:p-6 ${
          profile.isOnline
            ? 'border-emerald-500 bg-gradient-to-br from-emerald-50 to-teal-100/80 text-emerald-950 dark:border-emerald-500/80 dark:from-emerald-950/80 dark:to-teal-950/60 dark:text-emerald-50'
            : 'border-amber-400 bg-gradient-to-br from-orange-50 to-amber-100/80 text-amber-950 dark:border-amber-500/80 dark:from-orange-950/70 dark:to-amber-950/60 dark:text-amber-50'
        }`}
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wide opacity-75">
                {firstName}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  profile.isOnline
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-600 text-white'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full bg-white ${profile.isOnline ? 'live-radar-ping text-emerald-300' : ''}`}
                />
                {t(profile.isOnline ? 'Online' : 'Offline')}
              </span>
              {profile.verificationStatus === 'verified' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700/15 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>{t('NID & Skill Verified')}</span>
                </span>
              )}
            </div>

            <h1 className="text-xl font-extrabold sm:text-2xl">
              {t(profile.isOnline ? 'Online — Receiving Jobs' : 'Offline — Tap to Go Online')}
            </h1>
            <p className="text-xs font-medium opacity-80 sm:text-sm">
              {statusFeedback ||
                t(
                  profile.isOnline
                    ? 'Nearby customers can see you and send instant booking requests.'
                    : 'Turn on Online mode to share live GPS and receive nearby jobs.'
                )}
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => handleLiveToggle(!profile.isOnline)}
              className={`inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-6 py-3 text-base font-extrabold shadow-md transition active:scale-[0.99] disabled:opacity-65 sm:w-auto ${
                profile.isOnline
                  ? 'border border-rose-300 bg-white text-rose-700 hover:bg-rose-50 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {updatingStatus ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Power className="h-5 w-5" />
              )}
              <span>
                {t(profile.isOnline ? 'Go Offline' : 'Turn On Online & GPS')}
              </span>
            </button>

            <button
              type="button"
              disabled={updatingStatus}
              onClick={() => handleLiveToggle(true, true)}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-slate-900/15 bg-white/90 px-4 py-2.5 text-xs font-extrabold text-slate-800 shadow-sm transition hover:bg-white disabled:opacity-65 dark:border-white/20 dark:bg-slate-900/80 dark:text-white"
            >
              <Navigation className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <span>{t('Update GPS')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Compact 4-Pill Summary Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
        {statStrip.map((s) => (
          <Link
            key={s.label}
            href={s.href}
            className={`card-hover-lift rounded-2xl border p-3.5 shadow-sm ${s.cls}`}
          >
            <div className="text-xl font-extrabold sm:text-2xl">{s.value}</div>
            <div className="mt-0.5 text-xs font-semibold opacity-85">{t(s.label)}</div>
          </Link>
        ))}
      </div>

      {/* My Earnings & 10% Commission Breakdown */}
      <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
              <Wallet className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white sm:text-base">
                {t('My Earnings & Commission')}
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {stats.completed} {t('jobs done')} · {profile.experienceYears} {t('yrs exp')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEarningsOpen((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <span>{earningsOpen ? t('Hide breakdown') : t('Show breakdown')}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${earningsOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {/* Always-visible 3 compact Net/Commission pills */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-800/50 dark:bg-emerald-950/30">
            <div className="text-base font-extrabold text-emerald-800 dark:text-emerald-300 sm:text-lg">
              ৳{earnings.todayNet}
            </div>
            <div className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-200/80">
              {t('Today Net')}
            </div>
          </div>
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-800/50 dark:bg-blue-950/30">
            <div className="text-base font-extrabold text-blue-800 dark:text-blue-300 sm:text-lg">
              ৳{earnings.monthNet}
            </div>
            <div className="text-[11px] font-semibold text-blue-700/80 dark:text-blue-200/80">
              {t('This Month Net')}
            </div>
          </div>
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-800/50 dark:bg-indigo-950/30">
            <div className="text-base font-extrabold text-indigo-800 dark:text-indigo-300 sm:text-lg">
              ৳{earnings.totalNet}
            </div>
            <div className="text-[11px] font-semibold text-indigo-700/80 dark:text-indigo-200/80">
              {t('Net Take-Home Pay')}
            </div>
          </div>
        </div>

        {earningsOpen && (
          <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-950/60">
                <div className="font-semibold text-slate-500 dark:text-slate-400">
                  {t('Total Gross')}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-slate-900 dark:text-white">
                  ৳{earnings.totalGross}
                </div>
              </div>
              <div className="rounded-2xl bg-rose-50/70 p-3 dark:bg-rose-950/30">
                <div className="font-semibold text-rose-700 dark:text-rose-300">
                  {t('10% Platform Fee')}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-rose-700 dark:text-rose-300">
                  -৳{earnings.totalCommission}
                </div>
              </div>
              <div className="rounded-2xl bg-emerald-50/70 p-3 dark:bg-emerald-950/30">
                <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {t('Net Take-Home Pay')}
                </div>
                <div className="mt-0.5 text-sm font-extrabold text-emerald-800 dark:text-emerald-300">
                  ৳{earnings.totalNet}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('Recent Completed Payouts')}
              </div>
              {earnings.recentPayouts.length === 0 ? (
                <p className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-500 dark:bg-slate-950/60 dark:text-slate-400">
                  {t('No completed payouts yet.')}
                </p>
              ) : (
                <div className="space-y-2">
                  {earnings.recentPayouts.map((pay) => (
                    <Link
                      key={pay.id}
                      href={`/bookings/${pay.id}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5 text-xs transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span aria-hidden="true">{pay.serviceIcon}</span>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-slate-900 dark:text-white">
                            #{pay.id} · {pay.serviceName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {pay.completedDate} · ৳{pay.grossAmount} (−৳{pay.commissionAmount})
                          </div>
                        </div>
                      </div>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                        +৳{pay.netAmount}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Live Nearby Open Job Radar */}
      <ProviderOpenJobsRadar
        isOnline={profile.isOnline}
        verificationStatus={profile.verificationStatus}
        gpsSignal={gpsSignal}
      />

      {/* Card-Based Incoming Job Requests */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
            🔔 {t('Incoming Job Requests')} ({incoming.length})
          </h2>
          <Link
            href="/provider/bookings?filter=pending"
            className="text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
          >
            {t('All bookings')} →
          </Link>
        </div>

        {incoming.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-soft dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
            {t('No incoming requests right now.')}
          </div>
        ) : (
          <div className="space-y-3">
            {incoming.map((job) => (
              <div
                key={job.id}
                className="card-hover-lift rounded-3xl border border-amber-200 border-l-4 border-l-amber-500 bg-white p-4 shadow-soft dark:border-amber-800/50 dark:border-l-amber-500 dark:bg-navy-900 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-2xl dark:bg-amber-500/20">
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
                        {job.customerName} · {job.bookingDate} · {job.bookingTime}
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
                      {job.problemPhotoUrl && (
                        <div className="mt-2.5">
                          <ProblemPhotoPreview photoUrl={job.problemPhotoUrl} compact />
                        </div>
                      )}
                    </div>
                  </div>

                  <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-base font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    ৳{Math.round(job.estimatedPrice)}
                  </span>
                </div>

                {/* Huge Side-by-Side Accept / Decline Buttons */}
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busyJobId === job.id}
                    onClick={() => handleJobAction(job.id, 'accept')}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyJobId === job.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <span>✓ {t('Accept')}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyJobId === job.id}
                    onClick={() => handleJobAction(job.id, 'decline')}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-rose-200 bg-rose-50 px-4 py-3 text-sm font-extrabold text-rose-700 transition hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <span>✕ {t('Decline')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Active Jobs Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
            ⚡ {t('Active Jobs')} ({activeJobs.length})
          </h2>
          <Link
            href="/provider/bookings"
            className="text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
          >
            {t('All bookings')} →
          </Link>
        </div>

        {activeJobs.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-soft dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
            {t('No active jobs right now.')}
          </div>
        ) : (
          <div className="space-y-4">
            {activeJobs.map((job) => (
              <div
                key={job.id}
                className="card-hover-lift space-y-4 rounded-3xl border border-slate-200 border-l-4 border-l-emerald-500 bg-white p-4 shadow-soft dark:border-slate-800 dark:border-l-emerald-500 dark:bg-navy-900 sm:p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-2xl dark:bg-emerald-500/20">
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
                      <div className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        <span>{job.address}</span>
                      </div>
                      {job.problemPhotoUrl && (
                        <div className="mt-2.5">
                          <ProblemPhotoPreview photoUrl={job.problemPhotoUrl} compact />
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-3 py-1 text-sm font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                    ৳{Math.round(job.estimatedPrice)}
                  </span>
                </div>

                <BookingStepper status={job.status} />

                {/* ONE Giant Primary Next-Step Button */}
                {job.status === 'confirmed' ? (
                  <button
                    type="button"
                    disabled={busyJobId === job.id}
                    onClick={() => handleStartJobClick(job)}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                  >
                    {busyJobId === job.id ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <span>
                        🚀 {t('On the Way')} / {t('Start Job')}
                      </span>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyJobId === job.id}
                    onClick={() => handleJobAction(job.id, 'complete')}
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 px-5 py-3 text-base font-extrabold text-white shadow-md transition hover:brightness-110 disabled:opacity-60"
                  >
                    {busyJobId === job.id ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <>
                        <CheckCircle2 className="h-5 w-5" />
                        <span>{t('Mark Done')}</span>
                      </>
                    )}
                  </button>
                )}

                {/* 3 Big Colorful Action Tiles: Call | Chat | Map */}
                <div className="grid grid-cols-3 gap-2">
                  {job.customerPhone ? (
                    <a
                      href={`tel:${job.customerPhone}`}
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-2 text-xs font-extrabold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Phone className="h-4 w-4" />
                      <span>{t('Call')}</span>
                    </a>
                  ) : (
                    <Link
                      href={`/bookings/${job.id}#inbox`}
                      className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-2 text-xs font-extrabold text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <Phone className="h-4 w-4" />
                      <span>{t('Call')}</span>
                    </Link>
                  )}

                  <Link
                    href={`/bookings/${job.id}#inbox`}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-blue-200 bg-blue-50 px-2 text-xs font-extrabold text-blue-800 transition hover:bg-blue-100 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-300"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{t('Chat')}</span>
                  </Link>

                  <Link
                    href={`/bookings/${job.id}#live-map`}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-violet-200 bg-violet-50 px-2 text-xs font-extrabold text-violet-800 transition hover:bg-violet-100 dark:border-violet-800/50 dark:bg-violet-950/40 dark:text-violet-300"
                  >
                    <MapPin className="h-4 w-4" />
                    <span>{t('Map')}</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Tools & Account Anchor */}
      <section
        id="account"
        className="grid grid-cols-1 gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:grid-cols-2 sm:p-5"
      >
        <Link
          href="/provider/services"
          className="flex min-h-[54px] items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-bold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <span className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <span>
              {t('My Services')} ({stats.services})
            </span>
          </span>
          <span className="text-blue-600 dark:text-blue-400">→</span>
        </Link>

        <Link
          href="/provider/bookings"
          className="flex min-h-[54px] items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 font-bold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <span className="flex items-center gap-2.5">
            <Briefcase className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <span>{t('All bookings')}</span>
          </span>
          <span className="text-emerald-600 dark:text-emerald-400">→</span>
        </Link>
      </section>

      {pinModalJob && (
        <StartJobPinModal
          bookingId={pinModalJob.id}
          customerName={pinModalJob.customerName}
          serviceName={pinModalJob.serviceName}
          busy={busyJobId === pinModalJob.id}
          error={pinModalError}
          onClose={() => {
            if (busyJobId === null) {
              setPinModalJob(null);
              setPinModalError('');
            }
          }}
          onSubmit={(otp) => handleJobAction(pinModalJob.id, 'start', otp)}
        />
      )}
    </div>
  );
}
