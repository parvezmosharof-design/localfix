import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { toIsoStringSafe, toNullableIsoString } from '@/lib/validation';
import type { ComplaintStatus, PaymentStatus } from '@/lib/schema-types';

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
    const statusParam = searchParams.get('status') ?? 'all';
    const where: string[] = [];
    const params: unknown[] = [];

    if (statusParam === 'open' || statusParam === 'investigating' || statusParam === 'resolved') {
      params.push(statusParam);
      where.push(`cp.status = $${params.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const res = await dbQuery<{
      id: number;
      booking_id: number | null;
      subject: string;
      message: string;
      status: ComplaintStatus;
      admin_response: string | null;
      resolved_at: string | null;
      created_at: string;
      reporter_name: string;
      reporter_email: string;
      reporter_role: string;
      service_name: string | null;
      booking_payment_status: PaymentStatus | null;
      booking_price: string | null;
    }>(
      `SELECT cp.id,
              cp.booking_id,
              cp.subject,
              cp.message,
              cp.status,
              cp.admin_response,
              cp.resolved_at,
              cp.created_at,
              u.name AS reporter_name,
              u.email AS reporter_email,
              u.role AS reporter_role,
              s.name AS service_name,
              b.payment_status AS booking_payment_status,
              b.estimated_price AS booking_price
         FROM public.complaints cp
         JOIN public.users u ON u.id = cp.user_id
         LEFT JOIN public.bookings b ON b.id = cp.booking_id
         LEFT JOIN public.services s ON s.id = b.service_id
         ${whereSql}
        ORDER BY CASE cp.status WHEN 'open' THEN 1 WHEN 'investigating' THEN 2 ELSE 3 END,
                 cp.created_at DESC, cp.id DESC`,
      params
    );

    return NextResponse.json({
      ok: true,
      complaints: res.rows.map((c) => ({
        id: c.id,
        bookingId: c.booking_id,
        subject: c.subject,
        message: c.message,
        status: c.status,
        adminResponse: c.admin_response,
        resolvedAt: toNullableIsoString(c.resolved_at),
        createdAt: toIsoStringSafe(c.created_at),
        reporterName: c.reporter_name,
        reporterEmail: c.reporter_email,
        reporterRole: c.reporter_role,
        serviceName: c.service_name,
        bookingPaymentStatus: c.booking_payment_status,
        bookingPrice: c.booking_price !== null ? Number(c.booking_price) : null,
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/admin/complaints error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load complaints.' }, { status: 500 });
  }
}
