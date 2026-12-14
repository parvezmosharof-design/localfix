import React from 'react';
import { redirect } from 'next/navigation';
import { AdminDashboardClient, type AdminOverviewData } from '@/components/AdminDashboardClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import type { BookingStatus, ComplaintStatus, PaymentStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'admin') {
    redirect(dashboardPathForRole(user.role));
  }

  const initialData: AdminOverviewData = {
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
  };

  try {
    const [statsRes, pendingProsRes, bookingsRes, complaintsRes] = await Promise.all([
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
      }>(
        `SELECT pp.id, pp.user_id, u.name, u.email, u.phone,
                pp.service_area, pp.city, pp.experience_years, pp.id_number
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
    ]);

    const s = statsRes.rows[0];
    if (s) {
      initialData.stats = {
        grossRevenue: Number(s.gross_revenue) || 0,
        totalBookings: Number(s.total_bookings) || 0,
        verifiedProviders: Number(s.verified_providers) || 0,
        pendingProviders: Number(s.pending_providers) || 0,
        totalUsers: Number(s.total_users) || 0,
        openComplaints: Number(s.open_complaints) || 0,
      };
    }

    initialData.pendingPros = pendingProsRes.rows.map((p) => ({
      id: p.id,
      userId: p.user_id,
      name: p.name,
      email: p.email,
      phone: p.phone,
      serviceArea: p.service_area || p.city || 'Dhaka',
      experienceYears: p.experience_years,
      idNumber: p.id_number,
    }));

    initialData.latestBookings = bookingsRes.rows.map((b) => ({
      id: b.id,
      bookingDate: b.booking_date,
      bookingTime: b.booking_time.slice(0, 5),
      estimatedPrice: Number(b.estimated_price) || 0,
      status: b.status,
      paymentStatus: b.payment_status,
      serviceName: b.service_name,
      serviceIcon: b.service_icon || '🔧',
      customerName: b.customer_name,
      providerName: b.provider_name,
    }));

    initialData.openComplaints = complaintsRes.rows.map((c) => ({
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
    }));
  } catch (err) {
    console.error('[LocalFix v2] /admin overview error:', err);
  }

  return <AdminDashboardClient initialData={initialData} />;
}
