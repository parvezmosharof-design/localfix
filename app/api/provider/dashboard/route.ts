import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { haversineKm, resolveProviderCoords, toFiniteCoord } from '@/lib/locations';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

interface ProviderJobRow {
  id: number;
  booking_date: string;
  booking_time: string;
  address: string;
  latitude: string | null;
  longitude: string | null;
  problem_description: string | null;
  estimated_price: string;
  status: BookingStatus;
  payment_status: PaymentStatus;
  service_id: number;
  service_name: string;
  service_icon: string;
  category_name: string;
  customer_name: string;
  customer_phone: string | null;
}

export async function GET() {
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

    const [aggRes, pendingRes, activeRes] = await Promise.all([
      dbQuery<{
        pending_cnt: string;
        active_cnt: string;
        completed_cnt: string;
        service_cnt: string;
        earned: string;
      }>(
        `SELECT
           (SELECT COUNT(*) FROM public.bookings WHERE provider_id = $1 AND status = 'pending') AS pending_cnt,
           (SELECT COUNT(*) FROM public.bookings WHERE provider_id = $1 AND status IN ('confirmed','in_progress')) AS active_cnt,
           (SELECT COUNT(*) FROM public.bookings WHERE provider_id = $1 AND status = 'completed') AS completed_cnt,
           (SELECT COUNT(*) FROM public.provider_services WHERE provider_id = $1) AS service_cnt,
           COALESCE(
             (SELECT SUM(CASE WHEN p.status = 'paid' THEN p.amount ELSE 0 END)
                FROM public.payments p
                JOIN public.bookings b ON b.id = p.booking_id
               WHERE b.provider_id = $1),
             0
           ) AS earned`,
        [pid]
      ),
      dbQuery<ProviderJobRow>(
        `SELECT b.id,
                TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
                b.booking_time::text AS booking_time,
                b.address,
                b.latitude,
                b.longitude,
                b.problem_description,
                b.estimated_price,
                b.status,
                b.payment_status,
                b.service_id,
                s.name AS service_name,
                COALESCE(c.icon, '🔧') AS service_icon,
                c.name AS category_name,
                u.name AS customer_name,
                u.phone AS customer_phone
           FROM public.bookings b
           JOIN public.services s ON s.id = b.service_id
           JOIN public.service_categories c ON c.id = s.category_id
           JOIN public.users u ON u.id = b.customer_id
          WHERE b.provider_id = $1 AND b.status = 'pending'
          ORDER BY b.booking_date ASC, b.booking_time ASC
          LIMIT 10`,
        [pid]
      ),
      dbQuery<ProviderJobRow>(
        `SELECT b.id,
                TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
                b.booking_time::text AS booking_time,
                b.address,
                b.latitude,
                b.longitude,
                b.problem_description,
                b.estimated_price,
                b.status,
                b.payment_status,
                b.service_id,
                s.name AS service_name,
                COALESCE(c.icon, '🔧') AS service_icon,
                c.name AS category_name,
                u.name AS customer_name,
                u.phone AS customer_phone
           FROM public.bookings b
           JOIN public.services s ON s.id = b.service_id
           JOIN public.service_categories c ON c.id = s.category_id
           JOIN public.users u ON u.id = b.customer_id
          WHERE b.provider_id = $1 AND b.status IN ('confirmed','in_progress')
          ORDER BY CASE b.status WHEN 'in_progress' THEN 1 ELSE 2 END,
                   b.booking_date ASC, b.booking_time ASC
          LIMIT 10`,
        [pid]
      ),
    ]);

    const mapJob = (r: ProviderJobRow) => {
      const bLat = toFiniteCoord(r.latitude, -90, 90);
      const bLng = toFiniteCoord(r.longitude, -180, 180);
      const distanceKm =
        bLat !== null && bLng !== null ? haversineKm(proCoords.lat, proCoords.lng, bLat, bLng) : null;

      return {
        id: r.id,
        bookingDate: r.booking_date,
        bookingTime: r.booking_time.slice(0, 5),
        address: r.address,
        problemDescription: r.problem_description,
        estimatedPrice: Number(r.estimated_price) || 0,
        status: r.status,
        paymentStatus: r.payment_status,
        serviceId: r.service_id,
        serviceName: r.service_name,
        serviceIcon: r.service_icon || '🔧',
        categoryName: r.category_name,
        customerName: r.customer_name,
        customerPhone:
          r.status === 'confirmed' || r.status === 'in_progress' || r.status === 'completed'
            ? r.customer_phone
            : null,
        distanceKm,
      };
    };

    const agg = aggRes.rows[0];
    return NextResponse.json({
      ok: true,
      profile: {
        id: profile.id,
        isOnline: Boolean(profile.is_online),
        currentLat: profile.current_lat,
        currentLng: profile.current_lng,
        verificationStatus: profile.verification_status,
        rejectionReason: profile.rejection_reason,
        serviceArea: profile.service_area,
      },
      stats: {
        pending: Number(agg?.pending_cnt ?? 0),
        active: Number(agg?.active_cnt ?? 0),
        completed: Number(agg?.completed_cnt ?? 0),
        services: Number(agg?.service_cnt ?? 0),
        earned: Number(agg?.earned ?? 0),
      },
      incoming: pendingRes.rows.map(mapJob),
      activeJobs: activeRes.rows.map(mapJob),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/provider/dashboard error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load provider dashboard.' }, { status: 500 });
  }
}
