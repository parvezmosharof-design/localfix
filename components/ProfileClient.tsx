'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Loader2, LogOut, Moon, Sun, User as UserIcon, XCircle } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { DemoRoleSwitcher } from './DemoRoleSwitcher';
import type { UserRole } from '@/lib/schema-types';

export interface ProfileDataModel {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  city: string;
  address: string;
  serviceArea: string;
  bio: string;
}

export function ProfileClient({ initialProfile }: { initialProfile: ProfileDataModel }) {
  const router = useRouter();
  const { lang, setLang, theme, toggleTheme, t } = useAppPreferences();

  const [name, setName] = useState(initialProfile.name);
  const [phone, setPhone] = useState(initialProfile.phone);
  const [city, setCity] = useState(initialProfile.city);
  const [address, setAddress] = useState(initialProfile.address);
  const [serviceArea, setServiceArea] = useState(initialProfile.serviceArea);
  const [bio, setBio] = useState(initialProfile.bio);

  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setFeedback(null);
    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name, phone, city, address, serviceArea, bio }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !data?.ok) {
        setFeedback({ type: 'err', text: data?.error || 'Could not update profile.' });
      } else {
        setFeedback({ type: 'ok', text: t('Profile updated!') });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving profile.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      router.push('/login');
      router.refresh();
    }
  }

  const roleBadgeLabel =
    initialProfile.role === 'admin'
      ? t('Admin')
      : initialProfile.role === 'provider'
        ? t('Provider')
        : t('Customer');

  return (
    <div className="mx-auto max-w-xl space-y-5">
      {/* User Summary Card */}
      <div className="flex items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xl font-extrabold text-white shadow-sm">
            {name.slice(0, 1).toUpperCase() || <UserIcon className="h-6 w-6" />}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-extrabold text-slate-900 dark:text-white">
                {name}
              </h1>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-extrabold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                {roleBadgeLabel}
              </span>
            </div>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {initialProfile.email}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Switch Demo Role */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900">
        <DemoRoleSwitcher currentRole={initialProfile.role} currentEmail={initialProfile.email} />
      </div>

      {/* Quick Language & Theme Controls */}
      <div className="grid grid-cols-2 gap-3 rounded-3xl border border-slate-200 bg-white p-4 shadow-soft dark:border-slate-800 dark:bg-navy-900">
        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {t('Language')}
          </div>
          <div className="inline-flex w-full rounded-2xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setLang('bn')}
              className={`min-h-[40px] flex-1 rounded-xl text-xs font-extrabold transition ${
                lang === 'bn'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`min-h-[40px] flex-1 rounded-xl text-xs font-extrabold transition ${
                lang === 'en'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">{t('Theme')}</div>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 text-xs font-extrabold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="h-4 w-4" />
                <span>{t('Light Mode')}</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4" />
                <span>{t('Dark Mode')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editable Profile Form */}
      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6"
      >
        <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
          {t('Profile')}
        </h2>

        {feedback && (
          <div
            role={feedback.type === 'err' ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-2xl border p-3.5 text-sm font-bold ${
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

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            {t('Full name')}
          </label>
          <input
            type="text"
            required
            minLength={3}
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
            {t('Contact phone')}
          </label>
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="017XXXXXXXX"
            className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        {(initialProfile.role === 'customer' || initialProfile.role === 'provider') && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('City / Area')}
              </label>
              <input
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('Street address')}
              </label>
              <input
                type="text"
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>
        )}

        {initialProfile.role === 'provider' && (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('Service areas you cover')}
              </label>
              <input
                type="text"
                maxLength={255}
                value={serviceArea}
                onChange={(e) => setServiceArea(e.target.value)}
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase text-slate-500 dark:text-slate-400">
                {t('Bio / About you')}
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base text-slate-900 outline-none focus:border-blue-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-base font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-5 w-5 animate-spin" /> : <span>{t('Save Changes')}</span>}
        </button>
      </form>

      {/* Clear Red Logout Button */}
      <button
        type="button"
        disabled={loggingOut}
        onClick={handleLogout}
        className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 px-5 py-3 text-base font-extrabold text-white shadow-md transition hover:bg-rose-700 disabled:opacity-60"
      >
        {loggingOut ? <Loader2 className="h-5 w-5 animate-spin" /> : <LogOut className="h-5 w-5" />}
        <span>{t('Sign out')}</span>
      </button>
    </div>
  );
}
