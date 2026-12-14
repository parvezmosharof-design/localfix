'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Briefcase,
  CalendarCheck,
  CheckCheck,
  ChevronDown,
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
import { DemoRoleSwitcher } from './DemoRoleSwitcher';
import type { SessionUser } from '@/lib/schema-types';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

function getMobileNavItems(user: SessionUser | null): NavItem[] {
  if (user?.role === 'provider') {
    return [
      { label: 'Home', href: '/provider', icon: Home },
      { label: 'Jobs', href: '/provider/bookings', icon: Briefcase },
      { label: 'My Services', href: '/provider/services', icon: Wrench },
      { label: 'Profile', href: '/profile', icon: UserIcon },
    ];
  }
  if (user?.role === 'customer') {
    return [
      { label: 'Home', href: '/customer', icon: Home },
      { label: 'Find Pro', href: '/book', icon: MapPin },
      { label: 'Bookings', href: '/customer/bookings', icon: CalendarCheck },
      { label: 'Profile', href: '/profile', icon: UserIcon },
    ];
  }
  if (user?.role === 'admin') {
    return [
      { label: 'Overview', href: '/admin', icon: ShieldCheck },
      { label: 'Bookings', href: '/admin/bookings', icon: CalendarCheck },
      { label: 'Providers', href: '/admin/providers', icon: Briefcase },
      { label: 'Complaints', href: '/admin/complaints', icon: Grid2X2 },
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

  const [bellOpen, setBellOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<
    Array<{
      id: number;
      title: string;
      message: string | null;
      link: string | null;
      isRead: boolean;
      createdAt: string;
    }>
  >([]);
  const [loadingBell, setLoadingBell] = useState(false);
  const bellWrapRef = useRef<HTMLDivElement | null>(null);
  const userMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const notifAbortRef = useRef<AbortController | null>(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    notifAbortRef.current?.abort();
    const controller = new AbortController();
    notifAbortRef.current = controller;
    setLoadingBell(true);
    try {
      const res = await fetch('/api/notifications', {
        credentials: 'same-origin',
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        unreadCount?: number;
        notifications?: Array<{
          id: number;
          title: string;
          message: string | null;
          link: string | null;
          isRead: boolean;
          createdAt: string;
        }>;
      } | null;
      if (!controller.signal.aborted && res.ok && data?.ok) {
        setUnreadCount(Number(data.unreadCount ?? 0));
        if (Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      }
    } catch {
      // Ignore abort / silent header poll error.
    } finally {
      if (!controller.signal.aborted) {
        setLoadingBell(false);
      }
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      void loadNotifications();
    }
    return () => {
      notifAbortRef.current?.abort();
    };
  }, [loadNotifications, user]);

  useEffect(() => {
    setBellOpen(false);
    setUserMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!bellOpen && !userMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (bellOpen && bellWrapRef.current && !bellWrapRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
      if (
        userMenuOpen &&
        userMenuWrapRef.current &&
        !userMenuWrapRef.current.contains(e.target as Node)
      ) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [bellOpen, userMenuOpen]);

  async function markNotificationRead(id?: number) {
    try {
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(id ? { id } : { markAll: true }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        unreadCount?: number;
      } | null;
      if (res.ok && data?.ok) {
        setUnreadCount(Number(data.unreadCount ?? 0));
        setNotifications((prev) =>
          prev.map((n) => (id && n.id !== id ? n : { ...n, isRead: true }))
        );
      }
    } catch {
      // Ignore transient error.
    }
  }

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
              {user?.role === 'admin' ? (
                <>
                  <Link
                    href="/admin"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname === '/admin'
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('Overview')}
                  </Link>
                  <Link
                    href="/admin/providers"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname.startsWith('/admin/providers')
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('Providers')}
                  </Link>
                  <Link
                    href="/admin/bookings"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname.startsWith('/admin/bookings')
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('Bookings')}
                  </Link>
                  <Link
                    href="/admin/complaints"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname.startsWith('/admin/complaints')
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('Complaints')}
                  </Link>
                </>
              ) : user?.role === 'provider' ? (
                <>
                  <Link
                    href="/provider"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname === '/provider'
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('Dashboard')}
                  </Link>
                  <Link
                    href="/provider/bookings"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname.startsWith('/provider/bookings')
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('Jobs')}
                  </Link>
                  <Link
                    href="/provider/services"
                    className={`rounded-xl px-3 py-2 text-sm font-semibold transition ${
                      pathname.startsWith('/provider/services')
                        ? 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t('My Services')}
                  </Link>
                </>
              ) : (
                <>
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
                </>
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
                {/* Notification Bell Dropdown */}
                <div className="relative" ref={bellWrapRef}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !bellOpen;
                      setBellOpen(next);
                      if (next) {
                        setUserMenuOpen(false);
                        void loadNotifications();
                      }
                    }}
                    aria-label={t('Notifications')}
                    className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>

                  {bellOpen && (
                    <div className="fixed left-4 right-4 top-16 z-50 rounded-3xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-80">
                      <div className="flex items-center justify-between border-b border-slate-100 px-2 pb-2 dark:border-slate-800">
                        <span className="text-xs font-extrabold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                          {t('Notifications')}
                        </span>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => markNotificationRead()}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline dark:text-blue-400"
                          >
                            <CheckCheck className="h-3.5 w-3.5" />
                            <span>{t('Mark all read')}</span>
                          </button>
                        )}
                      </div>

                      <div className="mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                        {loadingBell && notifications.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-400">
                            {t('Loading...')}
                          </div>
                        ) : notifications.length === 0 ? (
                          <div className="py-6 text-center text-xs text-slate-400">
                            {t('No notifications yet.')}
                          </div>
                        ) : (
                          notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => {
                                if (!n.isRead) void markNotificationRead(n.id);
                                setBellOpen(false);
                                if (n.link) router.push(n.link);
                              }}
                              className={`w-full rounded-2xl p-2.5 text-left transition ${
                                n.isRead
                                  ? 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                                  : 'bg-blue-50/80 hover:bg-blue-100/70 dark:bg-blue-500/15 dark:hover:bg-blue-500/20'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                                  {n.title}
                                </span>
                                {!n.isRead && (
                                  <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                                )}
                              </div>
                              {n.message && (
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">
                                  {n.message}
                                </p>
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Logged-In User Dropdown Menu (with Profile & Quick Demo Switcher) */}
                <div className="relative" ref={userMenuWrapRef}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !userMenuOpen;
                      setUserMenuOpen(next);
                      if (next) setBellOpen(false);
                    }}
                    aria-expanded={userMenuOpen}
                    aria-haspopup="menu"
                    aria-label={t('Profile')}
                    className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 sm:px-3"
                  >
                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                      {user.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[110px] truncate sm:inline">
                      {user.name.split(' ')[0]}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-500 transition-transform ${
                        userMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {userMenuOpen && (
                    <div
                      role="menu"
                      className="fixed left-4 right-4 top-16 z-50 space-y-3 rounded-3xl border border-slate-200 bg-white p-3.5 shadow-2xl dark:border-slate-700 dark:bg-navy-900 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-72"
                    >
                      <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3 dark:border-slate-800">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-sm font-extrabold text-white">
                          {user.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                            {user.name}
                          </div>
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {user.email}
                          </div>
                        </div>
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-800 dark:bg-blue-500/20 dark:text-blue-300">
                          {t(
                            user.role === 'admin'
                              ? 'Admin'
                              : user.role === 'provider'
                                ? 'Provider'
                                : 'Customer'
                          )}
                        </span>
                      </div>

                      <DemoRoleSwitcher
                        currentRole={user.role}
                        currentEmail={user.email}
                        compact
                        onSwitched={() => setUserMenuOpen(false)}
                      />

                      <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <Link
                          href="/profile"
                          onClick={() => setUserMenuOpen(false)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          <UserIcon className="h-3.5 w-3.5" />
                          <span>{t('Profile')}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setUserMenuOpen(false);
                            void handleSignOut();
                          }}
                          disabled={signingOut}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-60 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-300"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>{t('Sign out')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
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
