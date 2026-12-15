import React from 'react';
import { redirect } from 'next/navigation';
import { AdminBookingsClient, type AdminBookingItem } from '@/components/AdminBookingsClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function AdminBookingsPage() {
  const user = await getVerifiedActiveUser();
  if (!user) redirect('/login');
  if (user.role !== 'admin') redirect(dashboardPathForRole(user.role));

  let bookings: AdminBookingItem[] = [];
  try {
    const res = await dbQuery<{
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
        ORDER BY b.created_at DESC, b.id DESC
        LIMIT 80`
    );

    bookings = res.rows.map((r) => ({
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
    }));
  } catch (err) {
    console.error('[LocalFix v2] /admin/bookings error:', err);
  }

  return <AdminBookingsClient initialBookings={bookings} />;
}
