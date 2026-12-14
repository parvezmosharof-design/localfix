'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, RefreshCw } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import { DEMO_ACCOUNTS, loginWithCredentials, type DemoAccountSpec } from '@/lib/demo-accounts';
import type { UserRole } from '@/lib/schema-types';

export function DemoRoleSwitcher({
  currentRole,
  currentEmail,
  compact = false,
  onSwitched,
}: {
  currentRole?: UserRole;
  currentEmail?: string;
  compact?: boolean;
  onSwitched?: () => void;
}) {
  const router = useRouter();
  const { t } = useAppPreferences();
  const [switchingRole, setSwitchingRole] = useState<UserRole | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSwitch(account: DemoAccountSpec) {
    if (switchingRole !== null) return;
    setErrorMsg('');
    setSwitchingRole(account.role);

    const result = await loginWithCredentials(account.email, account.password);
    if (!result.ok) {
      setErrorMsg(result.error || 'Could not switch demo account.');
      setSwitchingRole(null);
      return;
    }

    onSwitched?.();
    const destination = result.redirectTo || account.targetPath;
    router.push(destination);
    router.refresh();
    setSwitchingRole(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
          <RefreshCw className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>{t('Quick Switch Demo Role')}</span>
        </div>
        {switchingRole && (
          <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400">
            {t('Switching...')}
          </span>
        )}
      </div>

      {!compact && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('Switch role instantly for live demo without signing out.')}
        </p>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:border-rose-800/50 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        {DEMO_ACCOUNTS.map((acc) => {
          const isCurrent =
            currentEmail?.toLowerCase() === acc.email && currentRole === acc.role;
          const isBusy = switchingRole === acc.role;

          return (
            <button
              key={acc.role}
              type="button"
              disabled={switchingRole !== null}
              onClick={() => handleSwitch(acc)}
              className={`inline-flex min-h-[42px] items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-extrabold transition disabled:opacity-60 ${
                isCurrent
                  ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                  : acc.pillClass
              }`}
              title={`${t(acc.labelKey)}: ${acc.email}`}
            >
              {isBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <span className="truncate">{t(acc.labelKey)}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
