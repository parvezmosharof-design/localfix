import React from 'react';
import { redirect } from 'next/navigation';
import { AdminProvidersClient, type AdminProviderRow } from '@/components/AdminProvidersClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import type { VerificationStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function AdminProvidersPage() {
  const user = await getVerifiedActiveUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect(dashboardPathForRole(user.role));

  let providers: AdminProviderRow[] = [];
  try {
    const res = await dbQuery<{
      id: number;
      name: string;
      email: string;
      phone: string | null;
      service_area: string | null;
      city: string | null;
      experience_years: number;
      verification_status: VerificationStatus;
      is_online: boolean;
      service_count: string;
      completed_jobs: string;
      avg_rating: string;
    }>(
      `SELECT pp.id,
              u.name,
              u.email,
              u.phone,
              pp.service_area,
              pp.city,
              pp.experience_years,
              pp.verification_status,
              COALESCE(pp.is_online, FALSE) AS is_online,
              (SELECT COUNT(*) FROM public.provider_services ps WHERE ps.provider_id = pp.id) AS service_count,
              (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS completed_jobs,
              COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.provider_id = pp.id), 0) AS avg_rating
         FROM public.provider_profiles pp
         JOIN public.users u ON u.id = pp.user_id
        ORDER BY CASE pp.verification_status WHEN 'pending' THEN 1 WHEN 'verified' THEN 2 ELSE 3 END,
                 pp.created_at DESC`
    );

    providers = res.rows.map((p) => ({
      id: p.id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      serviceArea: p.service_area || p.city || 'Dhaka',
      experienceYears: p.experience_years,
      verificationStatus: p.verification_status,
      isOnline: Boolean(p.is_online),
      serviceCount: Number(p.service_count) || 0,
      completedJobs: Number(p.completed_jobs) || 0,
      avgRating: Math.round((Number(p.avg_rating) || 0) * 10) / 10,
    }));
  } catch (err) {
    console.error('[LocalFix v2] /admin/providers error:', err);
  }

  return <AdminProvidersClient initialProviders={providers} />;
}
