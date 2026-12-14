import React from 'react';
import { redirect } from 'next/navigation';
import { ProviderDashboardClient } from '@/components/ProviderDashboardClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import {
  fetchProviderDashboardData,
  type ProviderDashboardData,
} from '@/lib/provider-dashboard-data';

export const dynamic = 'force-dynamic';

const EMPTY_PROVIDER_DATA: ProviderDashboardData = {
  profile: {
    id: 0,
    isOnline: false,
    verificationStatus: 'pending',
    rejectionReason: null,
    serviceArea: null,
    experienceYears: 0,
    certificateTitle: null,
    nidVerified: false,
    certificateVerified: false,
    tradeTestPassed: false,
  },
  stats: { pending: 0, active: 0, completed: 0, services: 0, earned: 0 },
  earnings: {
    platformCommissionRate: 0.1,
    todayGross: 0,
    todayNet: 0,
    monthGross: 0,
    monthNet: 0,
    totalGross: 0,
    totalCommission: 0,
    totalNet: 0,
    recentPayouts: [],
  },
  incoming: [],
  activeJobs: [],
};

export default async function ProviderDashboardPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'provider') {
    redirect(dashboardPathForRole(user.role));
  }

  let initialData: ProviderDashboardData = EMPTY_PROVIDER_DATA;
  try {
    initialData = await fetchProviderDashboardData(user.id);
  } catch (err) {
    console.error('[LocalFix v2] /provider dashboard error:', err);
  }

  return <ProviderDashboardClient user={user} initialData={initialData} />;
}
