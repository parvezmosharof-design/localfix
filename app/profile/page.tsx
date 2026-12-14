import React from 'react';
import { redirect } from 'next/navigation';
import { ProfileClient, type ProfileDataModel } from '@/components/ProfileClient';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }

  const profile: ProfileDataModel = {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? '',
    avatarUrl: user.avatarUrl ?? '',
    role: user.role,
    city: '',
    address: '',
    serviceArea: '',
    bio: '',
  };

  try {
    if (user.role === 'customer') {
      const cp = await dbQuery<{ city: string | null; address: string | null }>(
        'SELECT city, address FROM public.customer_profiles WHERE user_id = $1 LIMIT 1',
        [user.id]
      );
      profile.city = cp.rows[0]?.city ?? '';
      profile.address = cp.rows[0]?.address ?? '';
    } else if (user.role === 'provider') {
      const pp = await dbQuery<{
        city: string | null;
        address: string | null;
        service_area: string | null;
        bio: string | null;
      }>(
        'SELECT city, address, service_area, bio FROM public.provider_profiles WHERE user_id = $1 LIMIT 1',
        [user.id]
      );
      profile.city = pp.rows[0]?.city ?? '';
      profile.address = pp.rows[0]?.address ?? '';
      profile.serviceArea = pp.rows[0]?.service_area ?? '';
      profile.bio = pp.rows[0]?.bio ?? '';
    }
  } catch (err) {
    console.error('[LocalFix v2] /profile load error:', err);
  }

  return <ProfileClient initialProfile={profile} />;
}
