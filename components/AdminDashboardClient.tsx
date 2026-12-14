'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Loader2,
  MessageSquareWarning,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { BookingStatus, ComplaintStatus, PaymentStatus } from '@/lib/schema-types';

export interface AdminOverviewData {
  stats: {
    grossRevenue: number;
    totalBookings: number;
    verifiedProviders: number;
    pendingProviders: number;
    totalUsers: number;
    openComplaints: number;
  };
  pendingPros: Array<{
    id: number;
    userId: number;
    name: string;
    email: string;
    phone: string | null;
    serviceArea: string;
    experienceYears: number;
    idNumber: string | null;
  }>;
  latestBookings: Array<{
    id: number;
    bookingDate: string;
    bookingTime: string;
    estimatedPrice: number;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    serviceName: string;
    serviceIcon: string;
    customerName: string;
    providerName: string;
  }>;
  openComplaints: Array<{
    id: number;
    bookingId: number | null;
    subject: string;
    message: string;
    status: ComplaintStatus;
    adminResponse: string | null;
    reporterName: string;
    reporterRole: string;
    bookingPaymentStatus: PaymentStatus | null;
    bookingPrice: number | null;
  }>;
}

export function AdminDashboardClient({ initialData }: { initialData: AdminOverviewData }) {
  const { t } = useAppPreferences();
  const [data, setData] = useState<AdminOverviewData>(initialData);
  const [tab, setTab] = useState<'providers' | 'bookings' | 'complaints'>(
    initialData.pendingPros.length > 0 ? 'providers' : 'bookings'
  );
  const [busyProviderId, setBusyProviderId] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [syncingDemo, setSyncingDemo] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState('');

  // Complaint modal state
  const [activeComplaint, setActiveComplaint] = useState<
    AdminOverviewData['openComplaints'][number] | null
  >(null);
  const [compStatus, setCompStatus] = useState<'investigating' | 'resolved' | 'dismissed'>(
    'resolved'
  );
  const [compNote, setCompNote] = useState('');
  const [compRefund, setCompRefund] = useState(false);
  const [savingComp, setSavingComp] = useState(false);

  async function refreshOverview() {
    const res = await fetch('/api/admin/overview', { credentials: 'same-origin' });
    const json = (await res.json().catch(() => null)) as
      | ({ ok?: boolean } & AdminOverviewData)
      | null;
    if (res.ok && json?.ok) {
      setData({
        stats: json.stats,
        pendingPros: json.pendingPros,
        latestBookings: json.latestBookings,
        openComplaints: json.openComplaints,
      });
    }
  }

  async function handleSyncDemoProviders() {
    if (syncingDemo) return;
    setErrorMsg('');
    setSyncSuccessMsg('');
    setSyncingDemo(true);
    try {
      const res = await fetch('/api/admin/seed-demo', {
        method: 'POST',
        credentials: 'same-origin',
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        summary?: {
          seededProvidersCount: number;
          activeServicesCount: number;
          bookingsInserted: number;
        };
      } | null;

      if (!res.ok || !json?.ok || !json.summary) {
        setErrorMsg(json?.error || 'Could not sync demo providers.');
      } else {
        setSyncSuccessMsg(
          `${json.summary.seededProvidersCount} ${t('demo providers synced across')} ${json.summary.activeServicesCount} ${t('Services')}`
        );
        await refreshOverview();
      }
    } catch {
      setErrorMsg('Network error syncing demo providers.');
    } finally {
      setSyncingDemo(false);
    }
  }

  async function handleVerifyProvider(id: number, verificationStatus: 'verified' | 'rejected') {
    if (busyProviderId !== null) return;
    setErrorMsg('');
    setBusyProviderId(id);
    try {
      const res = await fetch(`/api/admin/providers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ verificationStatus }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not update provider status.');
      } else {
        await refreshOverview();
      }
    } catch {
      setErrorMsg('Network error updating provider.');
    } finally {
      setBusyProviderId(null);
    }
  }

  async function handleResolveComplaint(e: React.FormEvent) {
    e.preventDefault();
    if (!activeComplaint || savingComp) return;
    setSavingComp(true);
    setErrorMsg('');
    try {
      const res = await fetch(`/api/admin/complaints/${activeComplaint.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          status: compStatus,
          adminNote: compNote,
          markRefunded: compRefund,
        }),
      });
      const json = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not update complaint.');
      } else {
        setActiveComplaint(null);
        await refreshOverview();
      }
    } catch {
      setErrorMsg('Network error updating complaint.');
    } finally {
      setSavingComp(false);
    }
  }

  const kpis = [
    {
      label: 'Gross revenue',
      value: `৳${Math.round(data.stats.grossRevenue)}`,
      href: '/admin/bookings',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-950 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200',
    },
    {
      label: 'Total Bookings',
      value: data.stats.totalBookings,
      href: '/admin/bookings',
      cls: 'border-blue-200 bg-blue-50 text-blue-950 dark:border-blue-800/50 dark:bg-blue-950/40 dark:text-blue-200',
    },
    {
      label: 'Verified pros',
      value: data.stats.verifiedProviders,
      href: '/admin/providers',
      cls: 'border-indigo-200 bg-indigo-50 text-indigo-950 dark:border-indigo-800/50 dark:bg-indigo-950/40 dark:text-indigo-200',
    },
    {
      label: 'Active Users',
      value: data.stats.totalUsers,
      href: '/admin/providers',
      cls: 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center sm:p-6">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-0.5 text-xs font-extrabold text-indigo-800 dark:bg-indigo-500/20 dark:text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{t('Admin')}</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('Admin Overview')}
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncingDemo}
            onClick={handleSyncDemoProviders}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-3.5 text-xs font-extrabold text-white shadow-sm transition hover:brightness-110 disabled:opacity-60"
          >
            {syncingDemo ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Database className="h-3.5 w-3.5" />
            )}
            <span>{syncingDemo ? t('Syncing...') : t('Sync Demo Providers')}</span>
          </button>
          <Link
            href="/admin/providers"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {t('Providers')}
          </Link>
          <Link
            href="/admin/bookings"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {t('Bookings')}
          </Link>
          <Link
            href="/admin/complaints"
            className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {t('Complaints')}
          </Link>
        </div>
      </div>

      {/* 4 Colorful KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {kpis.map((k) => (
          <Link
            key={k.label}
            href={k.href}
            className={`rounded-2xl border p-4 shadow-sm transition hover:-translate-y-0.5 ${k.cls}`}
          >
            <div className="text-2xl font-extrabold">{k.value}</div>
            <div className="mt-0.5 text-xs font-semibold opacity-85">{t(k.label)}</div>
          </Link>
        ))}
      </div>

      {/* Quick Alert Pills */}
      {(data.stats.pendingProviders > 0 || data.stats.openComplaints > 0) && (
        <div className="flex flex-wrap gap-2.5">
          {data.stats.pendingProviders > 0 && (
            <button
              type="button"
              onClick={() => setTab('providers')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-extrabold text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <UserCheck className="h-4 w-4" />
              <span>
                {data.stats.pendingProviders} {t('Pending Providers')}
              </span>
            </button>
          )}
          {data.stats.openComplaints > 0 && (
            <button
              type="button"
              onClick={() => setTab('complaints')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-2 text-xs font-extrabold text-rose-900 dark:border-rose-700/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <MessageSquareWarning className="h-4 w-4" />
              <span>
                {data.stats.openComplaints} {t('Open Complaints')}
              </span>
            </button>
          )}
        </div>
      )}

      {syncSuccessMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{syncSuccessMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
        >
          <XCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Clean Tabs */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('providers')}
          className={`min-h-[44px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
            tab === 'providers'
              ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
          }`}
        >
          {t('Pending Providers')} ({data.pendingPros.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('bookings')}
          className={`min-h-[44px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
            tab === 'bookings'
              ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
          }`}
        >
          {t('Latest Bookings')} ({data.latestBookings.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('complaints')}
          className={`min-h-[44px] rounded-full border px-4 py-1.5 text-xs font-bold transition ${
            tab === 'complaints'
              ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
          }`}
        >
          {t('Open Complaints')} ({data.openComplaints.length})
        </button>
      </div>

      {/* Tab Panel: Pending Providers */}
      {tab === 'providers' && (
        <div className="space-y-3">
          {data.pendingPros.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-soft dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
              {t('All provider applications are reviewed.')}
            </div>
          ) : (
            data.pendingPros.map((pro) => (
              <div
                key={pro.id}
                className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center"
              >
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {pro.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {pro.email} {pro.phone ? `· ${pro.phone}` : ''}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    📍 {pro.serviceArea} · {pro.experienceYears}y exp
                    {pro.idNumber ? ` · ID: ${pro.idNumber}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
                  <button
                    type="button"
                    disabled={busyProviderId === pro.id}
                    onClick={() => handleVerifyProvider(pro.id, 'verified')}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {busyProviderId === pro.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{t('Approve')}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={busyProviderId === pro.id}
                    onClick={() => handleVerifyProvider(pro.id, 'rejected')}
                    className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-extrabold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    <span>{t('Reject')}</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab Panel: Latest Bookings */}
      {tab === 'bookings' && (
        <div className="space-y-3">
          {data.latestBookings.map((b) => (
            <Link
              key={b.id}
              href={`/bookings/${b.id}`}
              className="flex flex-col justify-between gap-2 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft transition hover:border-blue-400 dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-xl dark:bg-blue-500/20">
                  {b.serviceIcon}
                </span>
                <div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                    #{b.id} · {b.serviceName}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {b.customerName} → {b.providerName} · {b.bookingDate} {b.bookingTime}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 sm:justify-end">
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {b.status.replace('_', ' ')}
                </span>
                <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                  ৳{Math.round(b.estimatedPrice)}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Tab Panel: Open Complaints */}
      {tab === 'complaints' && (
        <div className="space-y-3">
          {data.openComplaints.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-soft dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
              {t('No open complaints right now.')}
            </div>
          ) : (
            data.openComplaints.map((c) => (
              <div
                key={c.id}
                className="space-y-3 rounded-3xl border border-rose-200/80 bg-white p-5 shadow-soft dark:border-rose-800/40 dark:bg-navy-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-rose-500" />
                      <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                        {c.subject}
                      </h3>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      #{c.id} · {c.reporterName} ({c.reporterRole})
                      {c.bookingId ? ` · Booking #${c.bookingId}` : ''}
                    </p>
                  </div>

                  <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold capitalize text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                    {c.status}
                  </span>
                </div>

                <p className="text-sm text-slate-700 dark:text-slate-200">{c.message}</p>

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
                      setActiveComplaint(c);
                      setCompStatus(c.status === 'open' ? 'investigating' : 'resolved');
                      setCompNote(c.adminResponse ?? '');
                      setCompRefund(false);
                    }}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-2xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-blue-700"
                  >
                    {t('Resolve / Respond')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Resolve Complaint Modal */}
      {activeComplaint && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:rounded-3xl sm:p-6">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  #{activeComplaint.id} · {activeComplaint.subject}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeComplaint.reporterName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveComplaint(null)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleResolveComplaint} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                  {t('Status')}
                </label>
                <select
                  value={compStatus}
                  onChange={(e) =>
                    setCompStatus(e.target.value as 'investigating' | 'resolved' | 'dismissed')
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
                  value={compNote}
                  onChange={(e) => setCompNote(e.target.value)}
                  placeholder={t('Write response shown to the user...')}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {activeComplaint.bookingId && activeComplaint.bookingPaymentStatus === 'paid' && (
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
                  <input
                    type="checkbox"
                    checked={compRefund}
                    onChange={(e) => setCompRefund(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <span>
                    {t('Mark associated payment as refunded')} (৳
                    {Math.round(activeComplaint.bookingPrice ?? 0)})
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={savingComp}
                className="inline-flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-blue-600 px-5 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
              >
                {savingComp ? t('Saving...') : t('Save Decision')}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
