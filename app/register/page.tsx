import React from 'react';
import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/RegisterForm';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const user = await getVerifiedActiveUser().catch(() => null);
  if (user) {
    redirect(dashboardPathForRole(user.role));
  }

  const params = await searchParams;
  const initialRole = params.role === 'provider' ? 'provider' : 'customer';

  return <RegisterForm initialRole={initialRole} />;
}
