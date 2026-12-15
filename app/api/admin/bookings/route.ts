import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

const VALID_BOOKING_FILTERS = new Set([
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'rejected',
]);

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

    if (VALID_BOOKING_FILTERS.has(statusParam)) {
      params.push(statusParam);
      where.push(`b.status = $${params.length}`);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';

    const [countsRes, rowsRes] = await Promise.all([
      dbQuery<{
        all_cnt: string;
        pending_cnt: string;
        active_cnt: string;
        completed_cnt: string;
      }>(
        `SELECT COUNT(*) AS all_cnt,
                COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_cnt,
                COALESCE(SUM(CASE WHEN status IN ('confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS active_cnt,
                COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_cnt
           FROM public.bookings`
      ),
      dbQuery<{
        id: number;
        booking_date: string;
        booking_time: string;
        address: string;
        estimated_price: string;
        status: BookingStatus;
        payment_status: PaymentStatus;
        service_name: string;
        service_icon: string;
        customer_name: string;
        provider_name: string;
      }>(
        `SELECT b.id,
                TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
                b.booking_time::text AS booking_time,
                b.address,
                b.estimated_price,
                b.status,
                b.payment_status,
                s.name AS service_name,
                COALESCE(c.icon, '🔧') AS service_icon,
                cu.name AS customer_name,
                pu.name AS provider_name
           FROM public.bookings b
           JOIN public.services s ON s.id = b.service_id
           JOIN public.service_categories c ON c.id = s.category_id
           JOIN public.users cu ON cu.id = b.customer_id
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
           JOIN public.users pu ON pu.id = pp.user_id
           ${whereSql}
          ORDER BY b.created_at DESC, b.id DESC
          LIMIT 80`,
        params
      ),
    ]);

    const c = countsRes.rows[0];
    return NextResponse.json({
      ok: true,
      counts: {
        all: Number(c?.all_cnt ?? 0),
        pending: Number(c?.pending_cnt ?? 0),
        active: Number(c?.active_cnt ?? 0),
        completed: Number(c?.completed_cnt ?? 0),
      },
      bookings: rowsRes.rows.map((r) => ({
        id: r.id,
        bookingDate: toDatePart(r.booking_date),
        bookingTime: toTimePart(r.booking_time),
        address: r.address,
        estimatedPrice: Number(r.estimated_price) || 0,
        status: r.status,
        paymentStatus: r.payment_status,
        serviceName: r.service_name,
        serviceIcon: r.service_icon || '🔧',
        customerName: r.customer_name,
        providerName: r.provider_name,
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/admin/bookings error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load bookings.' }, { status: 500 });
  }
}
