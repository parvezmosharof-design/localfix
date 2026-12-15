import { dbQuery, ensureCoreExtensions } from './db';
import { toDatePart, toTimePart } from './validation';
import type { BookingStatus, ComplaintStatus, PaymentStatus, VerificationStatus } from './schema-types';

export interface AdminProviderReviewItem {
  id: number;
  userId?: number;
  name: string;
  email: string;
  phone: string | null;
  serviceArea: string;
  experienceYears: number;
  idNumber: string | null;
  nidNumber: string | null;
  nidDocumentUrl: string | null;
  certificateTitle: string | null;
  certificateUrl: string | null;
  portfolioSummary: string | null;
  nidVerified: boolean;
  certificateVerified: boolean;
  tradeTestPassed: boolean;
  verificationNotes: string | null;
  verificationStatus: VerificationStatus;
}

export interface AdminAnalyticsData {
  last7Days: Array<{
    date: string;
    label: string;
    bookings: number;
    revenue: number;
  }>;
  byCategory: Array<{
    name: string;
    icon: string;
    bookings: number;
    revenue: number;
  }>;
  byStatus: {
    pending: number;
    confirmed: number;
    in_progress: number;
    completed: number;
    cancelled: number;
  };
}

export interface AdminOverviewData {
  stats: {
    grossRevenue: number;
    totalBookings: number;
    verifiedProviders: number;
    pendingProviders: number;
    totalUsers: number;
    openComplaints: number;
  };
  pendingPros: AdminProviderReviewItem[];
  latestBookings: Array<{
    id: number;
    bookingDate: string;
    bookingTime: string;
    estimatedPrice: number;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    serviceName: string;
    serviceIcon: string;
    customerName: string;
    providerName: string;
  }>;
  openComplaints: Array<{
    id: number;
    bookingId: number | null;
    subject: string;
    message: string;
    status: ComplaintStatus;
    adminResponse: string | null;
    reporterName: string;
    reporterRole: string;
    bookingPaymentStatus: PaymentStatus | null;
    bookingPrice: number | null;
  }>;
  analytics: AdminAnalyticsData;
}

export const EMPTY_ADMIN_OVERVIEW: AdminOverviewData = {
  stats: {
    grossRevenue: 0,
    totalBookings: 0,
    verifiedProviders: 0,
    pendingProviders: 0,
    totalUsers: 0,
    openComplaints: 0,
  },
  pendingPros: [],
  latestBookings: [],
  openComplaints: [],
  analytics: {
    last7Days: [],
    byCategory: [],
    byStatus: {
      pending: 0,
      confirmed: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
    },
  },
};

export async function fetchAdminOverviewData(): Promise<AdminOverviewData> {
  await ensureCoreExtensions();

  const [
    statsRes,
    pendingProsRes,
    bookingsRes,
    complaintsRes,
    dailyRes,
    catRes,
    statusRes,
  ] = await Promise.all([
    dbQuery<{
      gross_revenue: string;
      total_bookings: string;
      verified_providers: string;
      pending_providers: string;
      total_users: string;
      open_complaints: string;
    }>(
      `SELECT
         COALESCE((SELECT SUM(CASE WHEN status = 'paid' THEN amount ELSE 0 END) FROM public.payments), 0) AS gross_revenue,
         (SELECT COUNT(*) FROM public.bookings) AS total_bookings,
         (SELECT COUNT(*) FROM public.provider_profiles WHERE verification_status = 'verified') AS verified_providers,
         (SELECT COUNT(*) FROM public.provider_profiles WHERE verification_status = 'pending') AS pending_providers,
         (SELECT COUNT(*) FROM public.users WHERE status = 'active') AS total_users,
         (SELECT COUNT(*) FROM public.complaints WHERE status IN ('open','investigating')) AS open_complaints`
    ),
    dbQuery<{
      id: number;
      user_id: number;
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
    }>(
      `SELECT pp.id,
              pp.user_id,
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
              pp.verification_status
         FROM public.provider_profiles pp
         JOIN public.users u ON u.id = pp.user_id
        WHERE pp.verification_status = 'pending'
        ORDER BY pp.created_at ASC
        LIMIT 20`
    ),
    dbQuery<{
      id: number;
      booking_date: string;
      booking_time: string;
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
        ORDER BY b.created_at DESC, b.id DESC
        LIMIT 12`
    ),
    dbQuery<{
      id: number;
      booking_id: number | null;
      subject: string;
      message: string;
      status: ComplaintStatus;
      admin_response: string | null;
      reporter_name: string;
      reporter_role: string;
      booking_payment_status: PaymentStatus | null;
      booking_price: string | null;
    }>(
      `SELECT cp.id,
              cp.booking_id,
              cp.subject,
              cp.message,
              cp.status,
              cp.admin_response,
              u.name AS reporter_name,
              u.role AS reporter_role,
              b.payment_status AS booking_payment_status,
              b.estimated_price AS booking_price
         FROM public.complaints cp
         JOIN public.users u ON u.id = cp.user_id
         LEFT JOIN public.bookings b ON b.id = cp.booking_id
        WHERE cp.status IN ('open','investigating')
        ORDER BY cp.created_at DESC, cp.id DESC
        LIMIT 20`
    ),
    dbQuery<{
      day_iso: string;
      day_label: string;
      bookings: string;
      revenue: string;
    }>(
      `WITH days AS (
         SELECT generate_series(
           (NOW() AT TIME ZONE 'Asia/Dhaka')::date - 6,
           (NOW() AT TIME ZONE 'Asia/Dhaka')::date,
           INTERVAL '1 day'
         )::date AS d
       )
       SELECT TO_CHAR(days.d, 'YYYY-MM-DD') AS day_iso,
              TO_CHAR(days.d, 'DD Mon') AS day_label,
              COUNT(b.id) AS bookings,
              COALESCE(SUM(CASE
                WHEN b.status NOT IN ('cancelled','rejected') THEN b.estimated_price
                ELSE 0
              END), 0) AS revenue
         FROM days
         LEFT JOIN public.bookings b
           ON COALESCE((b.created_at AT TIME ZONE 'Asia/Dhaka')::date, b.booking_date) = days.d
           OR b.booking_date = days.d
        GROUP BY days.d
        ORDER BY days.d ASC`
    ),
    dbQuery<{
      name: string;
      icon: string;
      bookings: string;
      revenue: string;
    }>(
      `SELECT c.name,
              COALESCE(c.icon, '🔧') AS icon,
              COUNT(b.id) AS bookings,
              COALESCE(SUM(CASE
                WHEN b.status NOT IN ('cancelled','rejected') THEN b.estimated_price
                ELSE 0
              END), 0) AS revenue
         FROM public.service_categories c
         LEFT JOIN public.services s ON s.category_id = c.id
         LEFT JOIN public.bookings b ON b.service_id = s.id
        GROUP BY c.id, c.name, c.icon, c.sort_order
        ORDER BY COUNT(b.id) DESC, c.sort_order ASC
        LIMIT 6`
    ),
    dbQuery<{ status: BookingStatus; cnt: string }>(
      `SELECT status, COUNT(*) AS cnt
         FROM public.bookings
        GROUP BY status`
    ),
  ]);

  const s = statsRes.rows[0];
  const byStatus = {
    pending: 0,
    confirmed: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const row of statusRes.rows) {
    const cnt = Number(row.cnt) || 0;
    if (row.status === 'pending') byStatus.pending += cnt;
    else if (row.status === 'confirmed') byStatus.confirmed += cnt;
    else if (row.status === 'in_progress') byStatus.in_progress += cnt;
    else if (row.status === 'completed') byStatus.completed += cnt;
    else if (row.status === 'cancelled' || row.status === 'rejected') byStatus.cancelled += cnt;
  }

  return {
    stats: {
      grossRevenue: Number(s?.gross_revenue ?? 0),
      totalBookings: Number(s?.total_bookings ?? 0),
      verifiedProviders: Number(s?.verified_providers ?? 0),
      pendingProviders: Number(s?.pending_providers ?? 0),
      totalUsers: Number(s?.total_users ?? 0),
      openComplaints: Number(s?.open_complaints ?? 0),
    },
    pendingPros: pendingProsRes.rows.map((p) => ({
      id: p.id,
      userId: p.user_id,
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
    })),
    latestBookings: bookingsRes.rows.map((b) => ({
      id: b.id,
      bookingDate: toDatePart(b.booking_date),
      bookingTime: toTimePart(b.booking_time),
      estimatedPrice: Number(b.estimated_price) || 0,
      status: b.status,
      paymentStatus: b.payment_status,
      serviceName: b.service_name,
      serviceIcon: b.service_icon || '🔧',
      customerName: b.customer_name,
      providerName: b.provider_name,
    })),
    openComplaints: complaintsRes.rows.map((c) => ({
      id: c.id,
      bookingId: c.booking_id,
      subject: c.subject,
      message: c.message,
      status: c.status,
      adminResponse: c.admin_response,
      reporterName: c.reporter_name,
      reporterRole: c.reporter_role,
      bookingPaymentStatus: c.booking_payment_status,
      bookingPrice: c.booking_price !== null ? Number(c.booking_price) : null,
    })),
    analytics: {
      last7Days: dailyRes.rows.map((d) => ({
        date: d.day_iso,
        label: d.day_label,
        bookings: Number(d.bookings) || 0,
        revenue: Math.round(Number(d.revenue) || 0),
      })),
      byCategory: catRes.rows.map((c) => ({
        name: c.name,
        icon: c.icon || '🔧',
        bookings: Number(c.bookings) || 0,
        revenue: Math.round(Number(c.revenue) || 0),
      })),
      byStatus,
    },
  };
}
