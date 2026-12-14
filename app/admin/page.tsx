import React from 'react';
import { redirect } from 'next/navigation';
import { DashboardShellCard, type DashboardStat } from '@/components/DashboardShellCard';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'admin') {
    redirect(dashboardPathForRole(user.role));
  }

  let activeUsers = 0;
  let pendingPros = 0;
  let activeServices = 0;
  let totalBookings = 0;

  try {
    const res = await dbQuery<{
      active_users: string;
      pending_pros: string;
      active_services: string;
      total_bookings: string;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM public.users WHERE status = 'active') AS active_users,
         (SELECT COUNT(*) FROM public.provider_profiles WHERE verification_status = 'pending') AS pending_pros,
         (SELECT COUNT(*) FROM public.services WHERE status = 'active') AS active_services,
         (SELECT COUNT(*) FROM public.bookings) AS total_bookings`
    );
    const row = res.rows[0];
    if (row) {
      activeUsers = Number(row.active_users) || 0;
      pendingPros = Number(row.pending_pros) || 0;
      activeServices = Number(row.active_services) || 0;
      totalBookings = Number(row.total_bookings) || 0;
    }
  } catch (err) {
    console.warn('[LocalFix v2] admin dashboard stats fallback:', err);
  }

  const stats: DashboardStat[] = [
    { label: 'Active Users', value: activeUsers, tone: 'blue' },
    { label: 'Pending Pros', value: pendingPros, tone: 'amber' },
    { label: 'Active Services', value: activeServices, tone: 'indigo' },
    { label: 'Total Bookings', value: totalBookings, tone: 'emerald' },
  ];

  return <DashboardShellCard titleKey="Admin Overview" user={user} stats={stats} />;
}
