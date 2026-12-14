import React from 'react';
import { redirect } from 'next/navigation';
import { AdminDashboardClient } from '@/components/AdminDashboardClient';
import { EMPTY_ADMIN_OVERVIEW, fetchAdminOverviewData } from '@/lib/admin-overview-data';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'admin') {
    redirect(dashboardPathForRole(user.role));
  }

  let initialData = EMPTY_ADMIN_OVERVIEW;
  try {
    initialData = await fetchAdminOverviewData();
  } catch (err) {
    console.error('[LocalFix v2] /admin overview error:', err);
  }

  return <AdminDashboardClient initialData={initialData} />;
}
