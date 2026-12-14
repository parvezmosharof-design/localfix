import React from 'react';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  const user = await getVerifiedActiveUser().catch(() => null);
  if (user) {
    redirect(dashboardPathForRole(user.role));
  }

  return <LoginForm />;
}
