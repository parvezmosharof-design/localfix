import React from 'react';
import { redirect } from 'next/navigation';
import { DashboardShellCard, type DashboardStat } from '@/components/DashboardShellCard';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function ProviderDashboardPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'provider') {
    redirect(dashboardPathForRole(user.role));
  }

  let pendingCount = 0;
  let activeCount = 0;
  let completedCount = 0;
  let serviceCount = 0;
  let verificationStatus = 'pending';
  let isOnline = false;
  let serviceArea = 'Dhaka';

  try {
    const res = await dbQuery<{
      id: number;
      verification_status: string;
      is_online: boolean;
      service_area: string | null;
      pending_cnt: string;
      active_cnt: string;
      completed_cnt: string;
      service_cnt: string;
    }>(
      `SELECT pp.id,
              pp.verification_status,
              pp.is_online,
              pp.service_area,
              (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = pp.id AND b.status = 'pending') AS pending_cnt,
              (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = pp.id AND b.status IN ('confirmed','in_progress')) AS active_cnt,
              (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS completed_cnt,
              (SELECT COUNT(*) FROM public.provider_services ps WHERE ps.provider_id = pp.id) AS service_cnt
         FROM public.provider_profiles pp
        WHERE pp.user_id = $1
        LIMIT 1`,
      [user.id]
    );
    const row = res.rows[0];
    if (row) {
      pendingCount = Number(row.pending_cnt) || 0;
      activeCount = Number(row.active_cnt) || 0;
      completedCount = Number(row.completed_cnt) || 0;
      serviceCount = Number(row.service_cnt) || 0;
      verificationStatus = row.verification_status || 'pending';
      isOnline = Boolean(row.is_online);
      serviceArea = row.service_area || 'Dhaka';
    }
  } catch (err) {
    console.warn('[LocalFix v2] provider dashboard stats fallback:', err);
  }

  const badgeLabel =
    verificationStatus === 'verified'
      ? 'Verified'
      : verificationStatus === 'rejected'
        ? 'Rejected'
        : 'Pending';

  const stats: DashboardStat[] = [
    { label: 'Pending', value: pendingCount, tone: 'amber' },
    { label: 'Jobs', value: activeCount, tone: 'blue' },
    { label: 'Bookings', value: completedCount, tone: 'emerald' },
    { label: 'My Services', value: serviceCount, tone: 'indigo' },
  ];

  return (
    <div id="services">
      <DashboardShellCard
        titleKey="Provider Dashboard"
        user={user}
        badgeText={badgeLabel}
        stats={stats}
        extraMeta={[
          { label: 'Online Status', value: isOnline ? 'Online' : 'Offline' },
          { label: 'Service areas you cover', value: serviceArea },
        ]}
      />
    </div>
  );
}
