import React from 'react';
import { redirect } from 'next/navigation';
import { ProfileClient, type ProfileDataModel } from '@/components/ProfileClient';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import type { VerificationStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  await ensureCoreExtensions();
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
    nidNumber: '',
    nidDocumentUrl: '',
    certificateTitle: '',
    certificateUrl: '',
    portfolioSummary: '',
    experienceYears: 0,
    verificationStatus: 'pending',
    nidVerified: false,
    certificateVerified: false,
    tradeTestPassed: false,
    verificationNotes: '',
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
        nid_number: string | null;
        id_number: string | null;
        nid_document_url: string | null;
        certificate_title: string | null;
        certificate_url: string | null;
        portfolio_summary: string | null;
        experience_years: number;
        verification_status: VerificationStatus;
        nid_verified: boolean;
        certificate_verified: boolean;
        trade_test_passed: boolean;
        verification_notes: string | null;
      }>(
        `SELECT city, address, service_area, bio,
                nid_number, id_number, nid_document_url,
                certificate_title, certificate_url, portfolio_summary,
                COALESCE(experience_years, 0) AS experience_years,
                verification_status,
                COALESCE(nid_verified, FALSE) AS nid_verified,
                COALESCE(certificate_verified, FALSE) AS certificate_verified,
                COALESCE(trade_test_passed, FALSE) AS trade_test_passed,
                verification_notes
           FROM public.provider_profiles
          WHERE user_id = $1
          LIMIT 1`,
        [user.id]
      );
      const row = pp.rows[0];
      if (row) {
        profile.city = row.city ?? '';
        profile.address = row.address ?? '';
        profile.serviceArea = row.service_area ?? '';
        profile.bio = row.bio ?? '';
        profile.nidNumber = row.nid_number ?? row.id_number ?? '';
        profile.nidDocumentUrl = row.nid_document_url ?? '';
        profile.certificateTitle = row.certificate_title ?? '';
        profile.certificateUrl = row.certificate_url ?? '';
        profile.portfolioSummary = row.portfolio_summary ?? '';
        profile.experienceYears = Number(row.experience_years) || 0;
        profile.verificationStatus = row.verification_status;
        profile.nidVerified = Boolean(row.nid_verified);
        profile.certificateVerified = Boolean(row.certificate_verified);
        profile.tradeTestPassed = Boolean(row.trade_test_passed);
        profile.verificationNotes = row.verification_notes ?? '';
      }
    }
  } catch (err) {
    console.error('[LocalFix v2] /profile load error:', err);
  }

  return <ProfileClient initialProfile={profile} />;
}
