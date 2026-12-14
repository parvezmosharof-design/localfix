import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import type { VerificationStatus } from '@/lib/schema-types';

export async function GET(req: NextRequest) {
  try {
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
              pp.experience_years,
              pp.id_number,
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
        experienceYears: p.experience_years,
        idNumber: p.id_number,
        verificationStatus: p.verification_status,
        rejectionReason: p.rejection_reason,
        isOnline: Boolean(p.is_online),
        serviceCount: Number(p.service_count) || 0,
        completedJobs: Number(p.completed_jobs) || 0,
        avgRating: Math.round((Number(p.avg_rating) || 0) * 10) / 10,
        createdAt: p.created_at,
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/admin/providers error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load providers.' }, { status: 500 });
  }
}
