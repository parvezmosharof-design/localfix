import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { haversineKm, resolveProviderCoords, toFiniteCoord } from '@/lib/locations';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

interface ProviderBookingListRow {
  id: number;
  booking_date: string;
  booking_time: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  problem_description: string | null;
  problem_photo_url: string | null;
  is_urgent: boolean;
  requires_otp: boolean;
  estimated_price: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  provider_note: string | null;
  cancel_reason: string | null;
  service_id: number;
  service_name: string;
  service_icon: string;
  category_name: string;
  duration_minutes: number;
  customer_name: string;
  customer_phone: string | null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'provider') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const profile = await getOrCreateProviderProfile(user.id);
    const pid = profile.id;
    const proCoords = resolveProviderCoords({
      providerId: pid,
      currentLat: profile.current_lat,
      currentLng: profile.current_lng,
      baseLat: profile.latitude,
      baseLng: profile.longitude,
      serviceArea: profile.service_area,
      city: profile.city,
      address: profile.address,
    });

    const { searchParams } = new URL(req.url);
    const filter = searchParams.get('filter') ?? 'all';

    const where = ['b.provider_id = $1'];
    if (filter === 'pending' || filter === 'incoming') {
      where.push("b.status = 'pending'");
    } else if (filter === 'active') {
      where.push("b.status IN ('confirmed','in_progress')");
    } else if (filter === 'completed') {
      where.push("b.status = 'completed'");
    }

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
           FROM public.bookings
          WHERE provider_id = $1`,
        [pid]
      ),
      dbQuery<ProviderBookingListRow>(
        `SELECT b.id,
                TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
                b.booking_time::text AS booking_time,
                b.address,
                b.latitude,
                b.longitude,
                b.problem_description,
                b.problem_photo_url,
                COALESCE(b.is_urgent, FALSE) AS is_urgent,
                COALESCE(b.start_otp, '') <> '' AS requires_otp,
                b.estimated_price,
                b.status,
                b.payment_status,
                b.provider_note,
                b.cancel_reason,
                b.service_id,
                s.name AS service_name,
                COALESCE(c.icon, '🔧') AS service_icon,
                c.name AS category_name,
                s.duration_minutes,
                u.name AS customer_name,
                u.phone AS customer_phone
           FROM public.bookings b
           JOIN public.services s ON s.id = b.service_id
           JOIN public.service_categories c ON c.id = s.category_id
           JOIN public.users u ON u.id = b.customer_id
          WHERE ${where.join(' AND ')}
          ORDER BY CASE b.status
                     WHEN 'pending' THEN 1
                     WHEN 'in_progress' THEN 2
                     WHEN 'confirmed' THEN 3
                     WHEN 'completed' THEN 4
                     ELSE 5
                   END,
                   b.booking_date ASC, b.booking_time ASC`,
        [pid]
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
      bookings: rowsRes.rows.map((r) => {
        const bLat = toFiniteCoord(r.latitude, -90, 90);
        const bLng = toFiniteCoord(r.longitude, -180, 180);
        return {
          id: r.id,
          bookingDate: toDatePart(r.booking_date),
          bookingTime: toTimePart(r.booking_time),
          address: r.address,
          problemDescription: r.problem_description,
          problemPhotoUrl: r.problem_photo_url ?? null,
          isUrgent: Boolean(r.is_urgent),
          requiresOtp: Boolean(r.requires_otp),
          estimatedPrice: Number(r.estimated_price) || 0,
          status: r.status,
          paymentStatus: r.payment_status,
          providerNote: r.provider_note,
          cancelReason: r.cancel_reason,
          serviceId: r.service_id,
          serviceName: r.service_name,
          serviceIcon: r.service_icon || '🔧',
          categoryName: r.category_name,
          durationMinutes: r.duration_minutes,
          customerName: r.customer_name,
          customerPhone:
            r.status === 'confirmed' || r.status === 'in_progress' || r.status === 'completed'
              ? r.customer_phone
              : null,
          distanceKm:
            bLat !== null && bLng !== null
              ? haversineKm(proCoords.lat, proCoords.lng, bLat, bLng)
              : null,
        };
      }),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/provider/bookings error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load provider bookings.' }, { status: 500 });
  }
}
