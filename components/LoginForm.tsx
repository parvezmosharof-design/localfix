'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, Eye, EyeOff, KeyRound, Loader2, LogIn, Sparkles } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { AuthMascotPanel, type MascotFocusMode } from './AuthMascotPanel';
import { DEMO_ACCOUNTS, loginWithCredentials, type DemoAccountSpec } from '@/lib/demo-accounts';
import type { UserRole } from '@/lib/schema-types';

export function LoginForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const { t } = useAppPreferences();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusMode, setFocusMode] = useState<MascotFocusMode>('idle');
  const [error, setError] = useState(initialError ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [demoRoleLoading, setDemoRoleLoading] = useState<UserRole | null>(null);

  async function submitCredentials(targetEmail: string, targetPassword: string, fallbackRedirect?: string) {
    const result = await loginWithCredentials(targetEmail, targetPassword);
    if (!result.ok) {
      setError(result.error || 'Invalid email or password.');
      setSubmitting(false);
      setDemoRoleLoading(null);
      return;
    }

    router.push(result.redirectTo || fallbackRedirect || '/customer');
    router.refresh();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || demoRoleLoading !== null) return;
    setError('');
    setSubmitting(true);
    await submitCredentials(email, password);
  }

  async function handleDemoSignIn(account: DemoAccountSpec) {
    if (submitting || demoRoleLoading !== null) return;
    setEmail(account.email);
    setPassword(account.password);
    setError('');
    setDemoRoleLoading(account.role);
    await submitCredentials(account.email, account.password, account.targetPath);
  }

  const isBusy = submitting || demoRoleLoading !== null;

  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-6 py-4 sm:py-8 lg:grid-cols-12">
      <div className="lg:sticky lg:top-24 lg:col-span-5">
        <AuthMascotPanel
          focusMode={focusMode}
          passwordVisible={showPassword}
          mode="login"
        />
      </div>

      <div className="space-y-5 lg:col-span-7">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-8">
          <div className="mb-6">
            <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#006A4E] to-[#10B981] text-white shadow-sm">
              <LogIn className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {t('Sign in to LocalFix')}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {t('Access your customer bookings, provider jobs, or admin tools.')}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Email address')}
              </label>
              <input
                id="login-email"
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

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200"
              >
                {t('Password')}
              </label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onFocus={() => setFocusMode('password')}
                  onBlur={() => setFocusMode('idle')}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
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

            <button
              type="submit"
              disabled={isBusy}
              className="btn-specular inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#006A4E] to-[#10B981] px-5 py-3 text-base font-bold text-white shadow-md disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>{t('Signing in...')}</span>
                </>
              ) : (
                <span>{t('Sign in')}</span>
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-300">
            {t("Don't have an account?")}{' '}
            <Link
              href="/register"
              className="font-bold text-[#006A4E] hover:underline dark:text-emerald-400"
            >
              {t('Create account')}
            </Link>
          </p>
        </div>

        {/* Quick Demo Accounts Panel (1-Click Sign In) */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-[#D97706] dark:bg-amber-500/20 dark:text-amber-300">
                <Sparkles className="h-4 w-4" />
              </span>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                {t('Demo Accounts (1-Click Sign In)')}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <KeyRound className="h-3 w-3" />
              <span>{t('Password: password')}</span>
            </span>
          </div>

          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
            {t('Tap any role below to sign in instantly and explore its dashboard.')}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {DEMO_ACCOUNTS.map((acc) => {
              const loadingThis = demoRoleLoading === acc.role;
              return (
                <button
                  key={acc.role}
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleDemoSignIn(acc)}
                  className={`card-hover-lift flex min-h-[112px] flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.99] disabled:opacity-60 ${acc.cardClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${acc.badgeClass}`}
                    >
                      {t(acc.labelKey)}
                    </span>
                    {loadingThis && <Loader2 className="h-4 w-4 animate-spin text-[#006A4E]" />}
                  </div>

                  <div className="mt-2 space-y-0.5">
                    <div className="break-all font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100">
                      {acc.email}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      pass: <code className="font-mono font-bold">{acc.password}</code>
                    </div>
                  </div>

                  <div className="mt-2 text-[11px] font-extrabold text-[#006A4E] dark:text-emerald-300">
                    {loadingThis ? t('Signing in...') : `${t('1-Click Sign In')} →`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
