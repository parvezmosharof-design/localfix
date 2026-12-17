'use client';

import dynamic from 'next/dynamic';

export const OpenJobsRadarMapDynamic = dynamic(() => import('./OpenJobsRadarMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 sm:h-[340px]">
      Loading nearby jobs map...
    </div>
  ),
});
