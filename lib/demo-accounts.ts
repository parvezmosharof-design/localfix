import type { UserRole } from './schema-types';

export interface DemoAccountSpec {
  role: UserRole;
  labelKey: 'Customer' | 'Provider' | 'Admin';
  email: string;
  password: string;
  subtitleKey: string;
  targetPath: '/customer' | '/provider' | '/admin';
  cardClass: string;
  badgeClass: string;
  pillClass: string;
}

export const DEMO_ACCOUNTS: DemoAccountSpec[] = [
  {
    role: 'customer',
    labelKey: 'Customer',
    email: 'customer@localfix.test',
    password: 'password',
    subtitleKey: 'Book services, pay and review',
    targetPath: '/customer',
    cardClass:
      'border-blue-200 bg-blue-50/75 hover:border-blue-500 hover:bg-blue-50 dark:border-blue-800/60 dark:bg-blue-950/35 dark:hover:border-blue-500 dark:hover:bg-blue-950/60',
    badgeClass: 'bg-blue-600 text-white',
    pillClass:
      'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-200 dark:hover:bg-blue-950/70',
  },
  {
    role: 'provider',
    labelKey: 'Provider',
    email: 'provider@localfix.test',
    password: 'password',
    subtitleKey: 'Accept jobs and set prices',
    targetPath: '/provider',
    cardClass:
      'border-emerald-200 bg-emerald-50/75 hover:border-emerald-500 hover:bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/60',
    badgeClass: 'bg-emerald-600 text-white',
    pillClass:
      'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/70',
  },
  {
    role: 'admin',
    labelKey: 'Admin',
    email: 'admin@localfix.test',
    password: 'password',
    subtitleKey: 'Verify pros and manage users',
    targetPath: '/admin',
    cardClass:
      'border-indigo-200 bg-indigo-50/75 hover:border-indigo-500 hover:bg-indigo-50 dark:border-indigo-800/60 dark:bg-indigo-950/35 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/60',
    badgeClass: 'bg-indigo-600 text-white',
    pillClass:
      'border-indigo-200 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800/60 dark:bg-indigo-950/40 dark:text-indigo-200 dark:hover:bg-indigo-950/70',
  },
];

export async function loginWithCredentials(
  email: string,
  password: string
): Promise<{
  ok: boolean;
  redirectTo?: string;
  error?: string;
}> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ email, password }),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      redirectTo?: string;
    } | null;

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || 'Invalid email or password.',
      };
    }

    return {
      ok: true,
      redirectTo: data.redirectTo,
    };
  } catch {
    return {
      ok: false,
      error: 'Network error. Please try again.',
    };
  }
}
