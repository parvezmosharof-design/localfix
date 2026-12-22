'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, User as UserIcon, Wrench } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { AuthMascotPanel, type MascotFocusMode } from './AuthMascotPanel';

export function RegisterForm({ initialRole }: { initialRole: 'customer' | 'provider' }) {
  const router = useRouter();
  const { t } = useAppPreferences();

  const [role, setRole] = useState<'customer' | 'provider'>(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Dhaka');
  const [address, setAddress] = useState('');
  const [serviceArea, setServiceArea] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusMode, setFocusMode] = useState<MascotFocusMode>('idle');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSuccess('');

    if (password !== passwordConfirm) {
      setError('The two passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          role,
          name,
          email,
          phone,
          city,
          address,
          serviceArea,
          password,
          passwordConfirm,
        }),
      });

      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        redirectTo?: string;
      } | null;

      if (!res.ok || !data?.ok) {
        setError(data?.error || 'Could not create your account.');
        setSubmitting(false);
        return;
      }

      setSuccess(t('Account created! Redirecting...'));
      router.push(data.redirectTo || (role === 'provider' ? '/provider' : '/customer'));
      router.refresh();
    } catch {
      setError('Network error. Please try again.');
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-6 py-4 sm:py-6 lg:grid-cols-12">
      <div className="lg:sticky lg:top-24 lg:col-span-5">
        <AuthMascotPanel
          focusMode={focusMode}
          passwordVisible={showPassword}
          mode="register"
        />
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-8 lg:col-span-7">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          {t('Create account')}
        </h1>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-medium text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Animated Role Selector Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setRole('customer')}
              className={`flex min-h-[60px] items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                role === 'customer'
                  ? 'border-blue-600 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-500/15 dark:text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                <UserIcon className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold">{t('Customer')}</div>
                <div className="text-xs opacity-75">{t('I want to book services')}</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setRole('provider')}
              className={`flex min-h-[60px] items-center gap-3 rounded-2xl border-2 p-3.5 text-left transition ${
                role === 'provider'
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-emerald-500 dark:bg-emerald-500/15 dark:text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Wrench className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold">{t('Provider')}</div>
                <div className="text-xs opacity-75">{t('I offer home services')}</div>
              </div>
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-name"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Full name')}
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                minLength={3}
                maxLength={120}
                value={name}
                onFocus={() => setFocusMode('email')}
                onBlur={() => setFocusMode('idle')}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rahim Uddin"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="reg-phone"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Phone number (optional)')}
              </label>
              <input
                id="reg-phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XXXXXXXX"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="reg-email"
              className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              {t('Email address')}
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onFocus={() => setFocusMode('email')}
              onBlur={() => setFocusMode('idle')}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-[#006A4E] focus:ring-2 focus:ring-[#006A4E]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-city"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('City / Area')}
              </label>
              <input
                id="reg-city"
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Dhaka"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label
                htmlFor="reg-address"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Street address')}
              </label>
              <input
                id="reg-address"
                type="text"
                maxLength={500}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House 12, Dhanmondi"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          {role === 'provider' && (
            <div>
              <label
                htmlFor="reg-area"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Service areas you cover')}
              </label>
              <input
                id="reg-area"
                type="text"
                required
                minLength={3}
                maxLength={255}
                value={serviceArea}
                onChange={(e) => setServiceArea(e.target.value)}
                placeholder="Dhanmondi, Gulshan, Banani"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-password"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Password')}
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={password}
                  onFocus={() => setFocusMode('password')}
                  onBlur={() => setFocusMode('idle')}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white py-3 pl-4 pr-12 text-base text-slate-900 outline-none transition focus:border-[#006A4E] focus:ring-2 focus:ring-[#006A4E]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reg-password-confirm"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Confirm password')}
              </label>
              <input
                id="reg-password-confirm"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={8}
                value={passwordConfirm}
                onFocus={() => setFocusMode('password')}
                onBlur={() => setFocusMode('idle')}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                placeholder="Repeat password"
                className="min-h-[48px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none transition focus:border-[#006A4E] focus:ring-2 focus:ring-[#006A4E]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-specular inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-3 text-base font-bold text-white shadow-md disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>{t('Creating account...')}</span>
              </>
            ) : (
              <span>{t('Create account')}</span>
            )}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-300">
          {t('Already registered?')}{' '}
          <Link href="/login" className="font-bold text-[#006A4E] hover:underline dark:text-emerald-400">
            {t('Sign in')}
          </Link>
        </p>
      </div>
    </div>
  );
}
