'use client';

import dynamic from 'next/dynamic';

export const LiveProviderMapDynamic = dynamic(() => import('./LiveProviderMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 md:h-[440px]">
      Loading interactive map...
    </div>
  ),
});
