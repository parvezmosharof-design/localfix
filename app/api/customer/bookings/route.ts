import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import { toDatePart, toIsoStringSafe, toNullableIsoString, toTimePart } from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

interface CustomerBookingRow {
  id: number;
  provider_id: number;
  service_id: number;
  booking_date: string;
  booking_time: string;
  address: string;
  problem_description: string | null;
  estimated_price: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  start_otp: string | null;
  is_urgent: boolean;
  provider_note: string | null;
  cancel_reason: string | null;
  created_at: string;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  service_name: string;
  category_name: string;
  service_icon: string;
  provider_name: string;
  provider_phone: string | null;
  provider_area: string | null;
}

export async function GET(req: NextRequest) {
  try {
    await ensureCoreExtensions();
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const filter = searchParams.get('filter') ?? 'all';

    const where = ['b.customer_id = $1'];
    if (filter === 'active') {
      where.push("b.status IN ('pending','confirmed','in_progress')");
    } else if (filter === 'completed') {
      where.push("b.status = 'completed'");
    } else if (filter === 'closed') {
      where.push("b.status IN ('rejected','cancelled')");
    }

    const [countsRes, listRes] = await Promise.all([
      dbQuery<{
        all_cnt: string;
        active_cnt: string;
        pending_cnt: string;
        completed_cnt: string;
        closed_cnt: string;
      }>(
        `SELECT COUNT(*) AS all_cnt,
                COALESCE(SUM(CASE WHEN status IN ('pending','confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS active_cnt,
                COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_cnt,
                COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_cnt,
                COALESCE(SUM(CASE WHEN status IN ('rejected','cancelled') THEN 1 ELSE 0 END), 0) AS closed_cnt
           FROM public.bookings
          WHERE customer_id = $1`,
        [user.id]
      ),
      dbQuery<CustomerBookingRow>(
        `SELECT b.id,
                b.provider_id,
                b.service_id,
                TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
                b.booking_time::text AS booking_time,
                b.address,
                b.problem_description,
                b.estimated_price,
                b.status,
                b.payment_status,
                b.start_otp,
                COALESCE(b.is_urgent, FALSE) AS is_urgent,
                b.provider_note,
                b.cancel_reason,
                b.created_at,
                b.accepted_at,
                b.started_at,
                b.completed_at,
                b.cancelled_at,
                s.name AS service_name,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS service_icon,
                pu.name AS provider_name,
                pu.phone AS provider_phone,
                pp.service_area AS provider_area
           FROM public.bookings b
           JOIN public.services s ON s.id = b.service_id
           JOIN public.service_categories c ON c.id = s.category_id
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
           JOIN public.users pu ON pu.id = pp.user_id
          WHERE ${where.join(' AND ')}
          ORDER BY CASE b.status
                     WHEN 'in_progress' THEN 1
                     WHEN 'confirmed' THEN 2
                     WHEN 'pending' THEN 3
                     WHEN 'completed' THEN 4
                     ELSE 5
                   END,
                   b.created_at DESC`,
        [user.id]
      ),
    ]);

    const c = countsRes.rows[0];
    return NextResponse.json({
      ok: true,
      counts: {
        all: Number(c?.all_cnt ?? 0),
        active: Number(c?.active_cnt ?? 0),
        pending: Number(c?.pending_cnt ?? 0),
        completed: Number(c?.completed_cnt ?? 0),
        closed: Number(c?.closed_cnt ?? 0),
      },
      bookings: listRes.rows.map((row) => ({
        id: row.id,
        providerId: row.provider_id,
        serviceId: row.service_id,
        bookingDate: toDatePart(row.booking_date),
        bookingTime: toTimePart(row.booking_time),
        address: row.address,
        problemDescription: row.problem_description,
        estimatedPrice: Number(row.estimated_price) || 0,
        status: row.status,
        paymentStatus: row.payment_status,
        startOtp: row.status === 'confirmed' ? row.start_otp : null,
        isUrgent: Boolean(row.is_urgent),
        providerNote: row.provider_note,
        cancelReason: row.cancel_reason,
        createdAt: toIsoStringSafe(row.created_at),
        acceptedAt: toNullableIsoString(row.accepted_at),
        startedAt: toNullableIsoString(row.started_at),
        completedAt: toNullableIsoString(row.completed_at),
        cancelledAt: toNullableIsoString(row.cancelled_at),
        serviceName: row.service_name,
        categoryName: row.category_name,
        serviceIcon: row.service_icon || '🔧',
        providerName: row.provider_name,
        providerPhone:
          row.status === 'confirmed' || row.status === 'in_progress' || row.status === 'completed'
            ? row.provider_phone
            : null,
        providerArea: row.provider_area,
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/customer/bookings error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to load bookings.' },
      { status: 500 }
    );
  }
}
