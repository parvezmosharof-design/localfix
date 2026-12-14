'use client';

import dynamic from 'next/dynamic';

export const BookingTrackingMapDynamic = dynamic(() => import('./BookingTrackingMap'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[300px] w-full items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-sm font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-900 md:h-[360px]">
      Loading live tracking map...
    </div>
  ),
});
