import React from 'react';
import { redirect } from 'next/navigation';
import { AdminProvidersClient, type AdminProviderRow } from '@/components/AdminProvidersClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import type { VerificationStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function AdminProvidersPage() {
  const user = await getVerifiedActiveUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect(dashboardPathForRole(user.role));

  let providers: AdminProviderRow[] = [];
  try {
    await ensureCoreExtensions();
    const res = await dbQuery<{
      id: number;
      name: string;
      email: string;
      phone: string | null;
      service_area: string | null;
      city: string | null;
      experience_years: number;
      id_number: string | null;
      nid_number: string | null;
      nid_document_url: string | null;
      certificate_title: string | null;
      certificate_url: string | null;
      portfolio_summary: string | null;
      nid_verified: boolean;
      certificate_verified: boolean;
      trade_test_passed: boolean;
      verification_notes: string | null;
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
              COALESCE(pp.experience_years, 0) AS experience_years,
              pp.id_number,
              COALESCE(NULLIF(pp.nid_number, ''), pp.id_number) AS nid_number,
              pp.nid_document_url,
              pp.certificate_title,
              pp.certificate_url,
              pp.portfolio_summary,
              COALESCE(pp.nid_verified, FALSE) AS nid_verified,
              COALESCE(pp.certificate_verified, FALSE) AS certificate_verified,
              COALESCE(pp.trade_test_passed, FALSE) AS trade_test_passed,
              pp.verification_notes,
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
      experienceYears: Number(p.experience_years) || 0,
      idNumber: p.id_number,
      nidNumber: p.nid_number,
      nidDocumentUrl: p.nid_document_url,
      certificateTitle: p.certificate_title,
      certificateUrl: p.certificate_url,
      portfolioSummary: p.portfolio_summary,
      nidVerified: Boolean(p.nid_verified),
      certificateVerified: Boolean(p.certificate_verified),
      tradeTestPassed: Boolean(p.trade_test_passed),
      verificationNotes: p.verification_notes,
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
