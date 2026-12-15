import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import { toIsoStringSafe } from '@/lib/validation';
import type { VerificationStatus } from '@/lib/schema-types';

export async function GET(req: NextRequest) {
  try {
    await ensureCoreExtensions();
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const filter = searchParams.get('status') ?? 'all';
    const where: string[] = [];
    const params: unknown[] = [];

    if (filter === 'pending' || filter === 'verified' || filter === 'rejected') {
      params.push(filter);
      where.push(`pp.verification_status = $${params.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const res = await dbQuery<{
      id: number;
      user_id: number;
      name: string;
      email: string;
      phone: string | null;
      user_status: string;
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
      rejection_reason: string | null;
      is_online: boolean;
      service_count: string;
      completed_jobs: string;
      avg_rating: string;
      created_at: string;
    }>(
      `SELECT pp.id,
              pp.user_id,
              u.name,
              u.email,
              u.phone,
              u.status AS user_status,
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
              pp.rejection_reason,
              COALESCE(pp.is_online, FALSE) AS is_online,
              (SELECT COUNT(*) FROM public.provider_services ps WHERE ps.provider_id = pp.id) AS service_count,
              (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS completed_jobs,
              COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.provider_id = pp.id), 0) AS avg_rating,
              pp.created_at
         FROM public.provider_profiles pp
         JOIN public.users u ON u.id = pp.user_id
         ${whereSql}
        ORDER BY CASE pp.verification_status WHEN 'pending' THEN 1 WHEN 'verified' THEN 2 ELSE 3 END,
                 pp.created_at DESC`,
      params
    );

    return NextResponse.json({
      ok: true,
      providers: res.rows.map((p) => ({
        id: p.id,
        userId: p.user_id,
        name: p.name,
        email: p.email,
        phone: p.phone,
        userStatus: p.user_status,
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
        rejectionReason: p.rejection_reason,
        isOnline: Boolean(p.is_online),
        serviceCount: Number(p.service_count) || 0,
        completedJobs: Number(p.completed_jobs) || 0,
        avgRating: Math.round((Number(p.avg_rating) || 0) * 10) / 10,
        createdAt: toIsoStringSafe(p.created_at),
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/admin/providers error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load providers.' }, { status: 500 });
  }
}
