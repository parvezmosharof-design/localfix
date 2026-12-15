import { dbQuery } from './db';
import { haversineKm, resolveProviderCoords, toFiniteCoord } from './locations';
import { getOrCreateProviderProfile } from './provider-helpers';
import { toDatePart, toTimePart } from './validation';
import type { BookingStatus, VerificationStatus } from './schema-types';

export interface ProviderJobCardItem {
  id: number;
  bookingDate: string;
  bookingTime: string;
  address: string;
  problemDescription: string | null;
  problemPhotoUrl: string | null;
  isUrgent: boolean;
  requiresOtp: boolean;
  estimatedPrice: number;
  status: BookingStatus;
  serviceId: number;
  serviceName: string;
  serviceIcon: string;
  categoryName: string;
  customerName: string;
  customerPhone: string | null;
  distanceKm: number | null;
}

export interface ProviderPayoutItem {
  id: number;
  serviceName: string;
  serviceIcon: string;
  completedDate: string;
  grossAmount: number;
  commissionAmount: number;
  netAmount: number;
}

export interface ProviderEarningsBreakdown {
  platformCommissionRate: number;
  todayGross: number;
  todayNet: number;
  monthGross: number;
  monthNet: number;
  totalGross: number;
  totalCommission: number;
  totalNet: number;
  recentPayouts: ProviderPayoutItem[];
}

export interface ProviderDashboardData {
  profile: {
    id: number;
    isOnline: boolean;
    currentLat?: number | null;
    currentLng?: number | null;
    verificationStatus: VerificationStatus;
    rejectionReason: string | null;
    serviceArea: string | null;
    experienceYears: number;
    certificateTitle: string | null;
    nidVerified: boolean;
    certificateVerified: boolean;
    tradeTestPassed: boolean;
  };
  stats: {
    pending: number;
    active: number;
    completed: number;
    services: number;
    earned: number;
  };
  earnings: ProviderEarningsBreakdown;
  incoming: ProviderJobCardItem[];
  activeJobs: ProviderJobCardItem[];
}

interface DbJobRow {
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
  service_id: number;
  service_name: string;
  service_icon: string;
  category_name: string;
  customer_name: string;
  customer_phone: string | null;
}

const COMMISSION_RATE = 0.1;

function splitGrossAndNet(grossRaw: number): { gross: number; commission: number; net: number } {
  const gross = Math.max(0, Math.round(grossRaw));
  const commission = Math.round(gross * COMMISSION_RATE);
  const net = Math.max(0, gross - commission);
  return { gross, commission, net };
}

export async function fetchProviderDashboardData(userId: number): Promise<ProviderDashboardData> {
  const profile = await getOrCreateProviderProfile(userId);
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

  const [aggRes, earningsRes, payoutsRes, pendingRes, activeRes] = await Promise.all([
    dbQuery<{
      pending_cnt: string;
      active_cnt: string;
      completed_cnt: string;
      service_cnt: string;
    }>(
      `SELECT
         (SELECT COUNT(*) FROM public.bookings WHERE provider_id = $1 AND status = 'pending') AS pending_cnt,
         (SELECT COUNT(*) FROM public.bookings WHERE provider_id = $1 AND status IN ('confirmed','in_progress')) AS active_cnt,
         (SELECT COUNT(*) FROM public.bookings WHERE provider_id = $1 AND status = 'completed') AS completed_cnt,
         (SELECT COUNT(*) FROM public.provider_services WHERE provider_id = $1) AS service_cnt`,
      [pid]
    ),
    dbQuery<{
      today_gross: string;
      month_gross: string;
      total_gross: string;
    }>(
      `SELECT
         COALESCE(SUM(CASE
           WHEN (COALESCE(completed_at, booking_date::timestamptz) AT TIME ZONE 'Asia/Dhaka')::date =
                (NOW() AT TIME ZONE 'Asia/Dhaka')::date
           THEN estimated_price ELSE 0 END), 0) AS today_gross,
         COALESCE(SUM(CASE
           WHEN DATE_TRUNC('month', COALESCE(completed_at, booking_date::timestamptz) AT TIME ZONE 'Asia/Dhaka') =
                DATE_TRUNC('month', NOW() AT TIME ZONE 'Asia/Dhaka')
           THEN estimated_price ELSE 0 END), 0) AS month_gross,
         COALESCE(SUM(estimated_price), 0) AS total_gross
       FROM public.bookings
      WHERE provider_id = $1
        AND status = 'completed'`,
      [pid]
    ),
    dbQuery<{
      id: number;
      service_name: string;
      service_icon: string;
      completed_date: string;
      estimated_price: string;
    }>(
      `SELECT b.id,
              s.name AS service_name,
              COALESCE(c.icon, '🔧') AS service_icon,
              TO_CHAR(COALESCE(b.completed_at, b.booking_date::timestamptz) AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM-DD') AS completed_date,
              b.estimated_price
         FROM public.bookings b
         JOIN public.services s ON s.id = b.service_id
         JOIN public.service_categories c ON c.id = s.category_id
        WHERE b.provider_id = $1
          AND b.status = 'completed'
        ORDER BY COALESCE(b.completed_at, b.booking_date::timestamptz) DESC, b.id DESC
        LIMIT 6`,
      [pid]
    ),
    dbQuery<DbJobRow>(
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
    dbQuery<DbJobRow>(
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

  const mapJob = (r: DbJobRow): ProviderJobCardItem => {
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
      serviceId: r.service_id,
      serviceName: r.service_name,
      serviceIcon: r.service_icon || '🔧',
      categoryName: r.category_name,
      customerName: r.customer_name,
      customerPhone:
        r.status === 'confirmed' || r.status === 'in_progress' || r.status === 'completed'
          ? r.customer_phone
          : null,
      distanceKm:
        bLat !== null && bLng !== null ? haversineKm(proCoords.lat, proCoords.lng, bLat, bLng) : null,
    };
  };

  const eRow = earningsRes.rows[0];
  const today = splitGrossAndNet(Number(eRow?.today_gross ?? 0));
  const month = splitGrossAndNet(Number(eRow?.month_gross ?? 0));
  const total = splitGrossAndNet(Number(eRow?.total_gross ?? 0));
  const agg = aggRes.rows[0];

  return {
    profile: {
      id: profile.id,
      isOnline: Boolean(profile.is_online),
      currentLat: profile.current_lat,
      currentLng: profile.current_lng,
      verificationStatus: profile.verification_status,
      rejectionReason: profile.rejection_reason,
      serviceArea: profile.service_area,
      experienceYears: Number(profile.experience_years) || 0,
      certificateTitle: profile.certificate_title ?? null,
      nidVerified: Boolean(profile.nid_verified),
      certificateVerified: Boolean(profile.certificate_verified),
      tradeTestPassed: Boolean(profile.trade_test_passed),
    },
    stats: {
      pending: Number(agg?.pending_cnt ?? 0),
      active: Number(agg?.active_cnt ?? 0),
      completed: Number(agg?.completed_cnt ?? 0),
      services: Number(agg?.service_cnt ?? 0),
      earned: total.net,
    },
    earnings: {
      platformCommissionRate: COMMISSION_RATE,
      todayGross: today.gross,
      todayNet: today.net,
      monthGross: month.gross,
      monthNet: month.net,
      totalGross: total.gross,
      totalCommission: total.commission,
      totalNet: total.net,
      recentPayouts: payoutsRes.rows.map((row) => {
        const split = splitGrossAndNet(Number(row.estimated_price) || 0);
        return {
          id: row.id,
          serviceName: row.service_name,
          serviceIcon: row.service_icon || '🔧',
          completedDate: toDatePart(row.completed_date),
          grossAmount: split.gross,
          commissionAmount: split.commission,
          netAmount: split.net,
        };
      }),
    },
    incoming: pendingRes.rows.map(mapJob),
    activeJobs: activeRes.rows.map(mapJob),
  };
}
