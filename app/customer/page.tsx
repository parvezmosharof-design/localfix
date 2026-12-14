import React from 'react';
import { redirect } from 'next/navigation';
import { DashboardShellCard, type DashboardStat } from '@/components/DashboardShellCard';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function CustomerDashboardPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'customer') {
    redirect(dashboardPathForRole(user.role));
  }

  let total = 0;
  let active = 0;
  let completed = 0;
  let locationLabel = 'Dhaka';

  try {
    const aggRes = await dbQuery<{
      total: string;
      active: string;
      completed: string;
      city: string | null;
      address: string | null;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM public.bookings WHERE customer_id = $1) AS total,
         (SELECT COUNT(*) FROM public.bookings WHERE customer_id = $1 AND status IN ('pending','confirmed','in_progress')) AS active,
         (SELECT COUNT(*) FROM public.bookings WHERE customer_id = $1 AND status = 'completed') AS completed,
         cp.city,
         cp.address
       FROM (SELECT $1::int AS uid) u
       LEFT JOIN public.customer_profiles cp ON cp.user_id = u.uid`,
      [user.id]
    );
    const row = aggRes.rows[0];
    if (row) {
      total = Number(row.total) || 0;
      active = Number(row.active) || 0;
      completed = Number(row.completed) || 0;
      locationLabel = row.address || row.city || 'Dhaka';
    }
  } catch (err) {
    console.warn('[LocalFix v2] customer dashboard stats fallback:', err);
  }

  const stats: DashboardStat[] = [
    { label: 'Total Bookings', value: total, tone: 'blue' },
    { label: 'Jobs', value: active, tone: 'amber' },
    { label: 'Bookings', value: completed, tone: 'emerald' },
    { label: 'Role', value: 'Customer', tone: 'indigo' },
  ];

  return (
    <DashboardShellCard
      titleKey="Customer Dashboard"
      user={user}
      stats={stats}
      extraMeta={[{ label: 'City / Area', value: locationLabel }]}
    />
  );
}
