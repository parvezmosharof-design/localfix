'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Edit3, Loader2, Plus, Trash2, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';

export interface ProviderOfferedServiceItem {
  serviceId: number;
  name: string;
  price: number;
  basePrice: number;
  durationMinutes: number;
  categoryName: string;
  icon: string;
  completedJobs: number;
  activeBookings: number;
}

export interface ProviderCatalogServiceItem {
  id: number;
  name: string;
  basePrice: number;
  durationMinutes: number;
  categoryName: string;
  icon: string;
}

export function ProviderServicesClient({
  initialOffered,
  catalog,
}: {
  initialOffered: ProviderOfferedServiceItem[];
  catalog: ProviderCatalogServiceItem[];
}) {
  const { t } = useAppPreferences();
  const [offered, setOffered] = useState<ProviderOfferedServiceItem[]>(initialOffered);
  const [serviceId, setServiceId] = useState<number>(catalog[0]?.id ?? 0);
  const [price, setPrice] = useState<string>(
    catalog[0] ? String(Math.round(catalog[0].basePrice)) : '500'
  );
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function refreshServices() {
    const res = await fetch('/api/provider/services', { credentials: 'same-origin' });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      offered?: ProviderOfferedServiceItem[];
    } | null;
    if (res.ok && data?.ok && Array.isArray(data.offered)) {
      setOffered(data.offered);
    }
  }

  function handleSelectService(nextId: number) {
    setServiceId(nextId);
    const existing = offered.find((o) => o.serviceId === nextId);
    if (existing) {
      setPrice(String(Math.round(existing.price)));
      return;
    }
    const catItem = catalog.find((c) => c.id === nextId);
    if (catItem) {
      setPrice(String(Math.round(catItem.basePrice)));
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving || serviceId <= 0) return;
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch('/api/provider/services', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ serviceId, price: Number(price) }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Could not save service price.' });
      } else {
        await refreshServices();
        setFeedback({ type: 'ok', text: t('Service rate saved!') });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving service.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id: number) {
    if (removingId !== null) return;
    setFeedback(null);
    setRemovingId(id);
    try {
      const res = await fetch(`/api/provider/services/${id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Could not remove this service.' });
      } else {
        setOffered((prev) => prev.filter((item) => item.serviceId !== id));
        setFeedback({ type: 'ok', text: t('Service removed.') });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while removing service.' });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {t('My Services')} ({offered.length})
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {t('Add services you offer and set clear BDT rates for customers.')}
          </p>
        </div>
        <Link
          href="/provider"
          className="inline-flex min-h-[46px] shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
        >
          ← {t('Dashboard')}
        </Link>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`flex items-center gap-2 rounded-2xl border p-4 text-sm font-bold ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <XCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Easy Add / Update Form */}
      <form
        id="service-form"
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6"
      >
        <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
          <Plus className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>{t('Add / Update Service')}</span>
        </h2>

        <div className="grid gap-3 sm:grid-cols-12">
          <div className="sm:col-span-6">
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              {t('Service')}
            </label>
            <select
              value={serviceId}
              onChange={(e) => handleSelectService(Number(e.target.value))}
              className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-semibold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name} (Base: ৳{Math.round(c.basePrice)})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="mb-1 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
              {t('Your rate (৳)')}
            </label>
            <input
              type="number"
              min={1}
              max={1000000}
              step="1"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="flex items-end sm:col-span-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>{t('Save Service')}</span>}
            </button>
          </div>
        </div>
      </form>

      {/* Colorful Offered Service Cards */}
      {offered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-soft dark:border-slate-800 dark:bg-navy-900 dark:text-slate-400">
          {t('No services added yet. Pick one above to start getting booked!')}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offered.map((s) => (
            <div
              key={s.serviceId}
              className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-2xl dark:bg-blue-500/20">
                    {s.icon}
                  </span>
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      {s.name}
                    </h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {t(s.categoryName)} · ~{s.durationMinutes} {t('min')}
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                  ৳{Math.round(s.price)}
                </span>
              </div>

              <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {t('Platform rate')}: ৳{Math.round(s.basePrice)}
                </span>
                <span>
                  {s.completedJobs} {t('jobs')}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setServiceId(s.serviceId);
                    setPrice(String(Math.round(s.price)));
                    document.getElementById('service-form')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t('Edit price')}</span>
                </button>
                <button
                  type="button"
                  disabled={removingId === s.serviceId}
                  onClick={() => handleRemove(s.serviceId)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  {removingId === s.serviceId ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('Remove')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
