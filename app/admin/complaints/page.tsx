import React from 'react';
import { redirect } from 'next/navigation';
import { AdminComplaintsClient, type AdminComplaintItem } from '@/components/AdminComplaintsClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import type { ComplaintStatus, PaymentStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function AdminComplaintsPage() {
  const user = await getVerifiedActiveUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect(dashboardPathForRole(user.role));

  let complaints: AdminComplaintItem[] = [];
  try {
    const res = await dbQuery<{
      id: number;
      booking_id: number | null;
      subject: string;
      message: string;
      status: ComplaintStatus;
      admin_response: string | null;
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
        ORDER BY CASE cp.status WHEN 'open' THEN 1 WHEN 'investigating' THEN 2 ELSE 3 END,
                 cp.created_at DESC, cp.id DESC`
    );

    complaints = res.rows.map((c) => ({
      id: c.id,
      bookingId: c.booking_id,
      subject: c.subject,
      message: c.message,
      status: c.status,
      adminResponse: c.admin_response,
      reporterName: c.reporter_name,
      reporterEmail: c.reporter_email,
      reporterRole: c.reporter_role,
      serviceName: c.service_name,
      bookingPaymentStatus: c.booking_payment_status,
      bookingPrice: c.booking_price !== null ? Number(c.booking_price) : null,
    }));
  } catch (err) {
    console.error('[LocalFix v2] /admin/complaints error:', err);
  }

  return <AdminComplaintsClient initialComplaints={complaints} />;
}
