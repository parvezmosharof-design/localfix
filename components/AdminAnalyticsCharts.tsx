'use client';

import React from 'react';
import { BarChart3, PieChart } from 'lucide-react';
import { useAppPreferences } from './AppProviders';
import type { AdminAnalyticsData } from '@/lib/admin-overview-data';

export function AdminAnalyticsCharts({ analytics }: { analytics: AdminAnalyticsData }) {
  const { t } = useAppPreferences();

  const days = analytics.last7Days;
  const maxBookings = Math.max(1, ...days.map((d) => d.bookings));
  const total7dBookings = days.reduce((sum, d) => sum + d.bookings, 0);
  const total7dRevenue = days.reduce((sum, d) => sum + d.revenue, 0);

  const maxCatBookings = Math.max(1, ...analytics.byCategory.map((c) => c.bookings));

  const statusItems: Array<{
    key: keyof AdminAnalyticsData['byStatus'];
    label: string;
    cls: string;
  }> = [
    {
      key: 'pending',
      label: 'Pending',
      cls: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300',
    },
    {
      key: 'confirmed',
      label: 'Confirmed',
      cls: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300',
    },
    {
      key: 'in_progress',
      label: 'On the way',
      cls: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800/60 dark:bg-indigo-950/40 dark:text-indigo-300',
    },
    {
      key: 'completed',
      label: 'Completed',
      cls: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300',
    },
    {
      key: 'cancelled',
      label: 'Cancelled',
      cls: 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300',
    },
  ];

  // SVG chart dimensions (scales cleanly in responsive viewBox)
  const viewW = 420;
  const viewH = 148;
  const padBottom = 26;
  const padTop = 20;
  const chartH = viewH - padBottom - padTop;
  const slotW = days.length > 0 ? viewW / days.length : viewW;
  const barW = Math.min(34, Math.max(18, slotW * 0.56));

  return (
    <section className="grid gap-4 lg:grid-cols-12">
      {/* 7-Day Bookings & Revenue SVG Bar Chart */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {t('7-Day Bookings & Revenue')}
            </h2>
          </div>
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {total7dBookings} {t('Bookings')} · ৳{total7dRevenue}
          </div>
        </div>

        <div className="mt-4">
          <svg
            viewBox={`0 0 ${viewW} ${viewH}`}
            className="h-40 w-full overflow-visible"
            role="img"
            aria-label={t('7-Day Bookings & Revenue')}
          >
            <line
              x1={0}
              y1={viewH - padBottom}
              x2={viewW}
              y2={viewH - padBottom}
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-800"
              strokeWidth={1.5}
            />

            {days.map((d, idx) => {
              const barH = d.bookings > 0 ? Math.max(8, (d.bookings / maxBookings) * chartH) : 4;
              const x = idx * slotW + (slotW - barW) / 2;
              const y = viewH - padBottom - barH;
              const shortDay = d.label.split(' ')[0] ?? d.date.slice(8);

              return (
                <g key={d.date}>
                  <title>{`${d.label}: ${d.bookings} bookings · ৳${d.revenue}`}</title>
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={barH}
                    rx={6}
                    className={
                      d.bookings > 0
                        ? 'fill-blue-600 dark:fill-blue-500'
                        : 'fill-slate-200 dark:fill-slate-800'
                    }
                  />
                  {d.bookings > 0 && (
                    <text
                      x={x + barW / 2}
                      y={y - 5}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      className="fill-slate-700 dark:fill-slate-200"
                    >
                      {d.bookings}
                    </text>
                  )}
                  <text
                    x={x + barW / 2}
                    y={viewH - 7}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="600"
                    className="fill-slate-500 dark:fill-slate-400"
                  >
                    {shortDay}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Compact Status Breakdown Strip */}
        <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800 sm:grid-cols-5">
          {statusItems.map((st) => (
            <div
              key={st.key}
              className={`rounded-xl border px-1.5 py-2 text-center ${st.cls}`}
            >
              <div className="text-sm font-extrabold">{analytics.byStatus[st.key]}</div>
              <div className="truncate text-[10px] font-bold opacity-85">{t(st.label)}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Top Categories Progress Bars */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-soft dark:border-slate-800 dark:bg-navy-900 lg:col-span-5">
        <div className="flex items-center gap-2">
          <PieChart className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            {t('Top Categories')}
          </h2>
        </div>

        <div className="mt-4 space-y-3">
          {analytics.byCategory.map((cat) => {
            const pct = Math.max(4, Math.round((cat.bookings / maxCatBookings) * 100));
            return (
              <div key={cat.name} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                    <span aria-hidden="true">{cat.icon}</span>
                    <span>{t(cat.name)}</span>
                  </span>
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {cat.bookings} · ৳{cat.revenue}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all"
                    style={{ width: `${cat.bookings > 0 ? pct : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
