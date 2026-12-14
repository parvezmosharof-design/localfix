'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Briefcase,
  CalendarCheck,
  Grid2X2,
  Home,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { SessionUser } from '@/lib/schema-types';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getMobileNavItems(user: SessionUser | null): NavItem[] {
  if (user?.role === 'provider') {
    return [
      { label: 'Home', href: '/', icon: Home },
      { label: 'Jobs', href: '/provider', icon: Briefcase },
      { label: 'My Services', href: '/provider#services', icon: Wrench },
      { label: 'Profile', href: '/provider#account', icon: UserIcon },
    ];
  }
  if (user?.role === 'customer') {
    return [
      { label: 'Home', href: '/', icon: Home },
      { label: 'Find Pro', href: '/book', icon: MapPin },
      { label: 'Bookings', href: '/customer/bookings', icon: CalendarCheck },
      { label: 'Profile', href: '/customer', icon: UserIcon },
    ];
  }
  if (user?.role === 'admin') {
    return [
      { label: 'Overview', href: '/admin', icon: ShieldCheck },
      { label: 'Bookings', href: '/admin#metrics', icon: CalendarCheck },
      { label: 'Providers', href: '/admin#account', icon: Briefcase },
      { label: 'More', href: '/', icon: Grid2X2 },
    ];
  }
  return [
    { label: 'Home', href: '/', icon: Home },
    { label: 'Services', href: '/services', icon: Grid2X2 },
    { label: 'Find Pro', href: '/book', icon: MapPin },
    { label: 'Sign in', href: '/login', icon: LogIn },
  ];
}

export function AppShell({
  user,
  children,
}: {
  user: SessionUser | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { lang, setLang, theme, toggleTheme, t } = useAppPreferences();
  const [signingOut, setSigningOut] = useState(false);

  const dashboardHref =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'provider'
        ? '/provider'
        : '/customer';

  const mobileItems = getMobileNavItems(user);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      router.push('/login');
      router.refresh();
      setSigningOut(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-navy-950/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-base text-white shadow-sm">
                🔧
              </span>
              <span>LocalFix</span>
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
              <Link
                href="/"
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  pathname === '/'
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {t('Home')}
              </Link>
              <Link
                href="/services"
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  pathname.startsWith('/services')
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {t('Services')}
              </Link>
              <Link
                href="/book"
                className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  pathname.startsWith('/book')
                    ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {t('Find Pro')}
              </Link>
              {user && (
                <Link
                  href={dashboardHref}
                  className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                    pathname.startsWith(dashboardHref)
                      ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {t('Dashboard')}
                </Link>
              )}
            </nav>
          </div>

          {/* Controls: Language Pill + Theme Toggle + User Menu */}
          <div className="flex items-center gap-2">
            {/* Bangla | EN pill toggle */}
            <div
              className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800/80"
              role="group"
              aria-label="Language switch"
            >
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                  lang === 'bn'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
                aria-pressed={lang === 'bn'}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-full px-2.5 py-1 text-xs font-bold transition ${
                  lang === 'en'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
                aria-pressed={lang === 'en'}
              >
                EN
              </button>
            </div>

            {/* Dark / Light theme button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300 dark:hover:bg-slate-700"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  href={dashboardHref}
                  className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:inline-flex"
                >
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                    {user.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="max-w-[110px] truncate">{user.name.split(' ')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-rose-700 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
                  title={t('Sign out')}
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">{t('Sign out')}</span>
                </button>
              </div>
            ) : (
              <div className="hidden items-center gap-2 sm:flex">
                <Link
                  href="/login"
                  className="rounded-xl px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {t('Sign in')}
                </Link>
                <Link
                  href="/register"
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
                >
                  {t('Create account')}
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:pb-12">{children}</main>

      {/* Desktop Footer */}
      <footer className="hidden border-t border-slate-200 bg-white py-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-navy-950 dark:text-slate-400 md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4">
          <span>&copy; {new Date().getFullYear()} LocalFix · Next.js v2</span>
          <span>Dhaka, Bangladesh</span>
        </div>
      </footer>

      {/* Sticky Mobile Bottom Navigation Bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 grid auto-cols-fr grid-flow-col border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-md dark:border-slate-800 dark:bg-navy-950/95 md:hidden"
        style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
        aria-label="Mobile navigation"
      >
        {mobileItems.map((item) => {
          const Icon = item.icon;
          const baseHref = item.href.split('#')[0] || '/';
          const isActive =
            baseHref === '/'
              ? pathname === '/' && !item.href.includes('#')
              : pathname === baseHref && !item.href.includes('#');

          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-semibold transition ${
                isActive
                  ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate">{t(item.label)}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
