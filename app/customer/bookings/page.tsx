import React from 'react';
import { redirect } from 'next/navigation';
import {
  CustomerBookingsClient,
  type CustomerBookingItem,
} from '@/components/CustomerBookingsClient';
import { dashboardPathForRole, getSessionUser, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function CustomerBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ booked?: string }>;
}) {
  const session = await getSessionUser();
  if (!session) {
    redirect('/login');
  }

  const sp = await searchParams;
  const justBooked = sp.booked === '1';

  let user = session;
  let inactiveUser = false;
  let bookings: CustomerBookingItem[] = [];

  try {
    const verified = await getVerifiedActiveUser();
    if (!verified) {
      inactiveUser = true;
    } else {
      user = verified;
      if (user.role === 'customer') {
        await ensureCoreExtensions();
        const res = await dbQuery<{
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
          service_name: string;
          category_name: string;
          service_icon: string;
          provider_name: string;
          provider_phone: string | null;
        }>(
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
                  s.name AS service_name,
                  c.name AS category_name,
                  COALESCE(c.icon, '🔧') AS service_icon,
                  pu.name AS provider_name,
                  pu.phone AS provider_phone
             FROM public.bookings b
             JOIN public.services s ON s.id = b.service_id
             JOIN public.service_categories c ON c.id = s.category_id
             JOIN public.provider_profiles pp ON pp.id = b.provider_id
             JOIN public.users pu ON pu.id = pp.user_id
            WHERE b.customer_id = $1
            ORDER BY CASE b.status
                       WHEN 'in_progress' THEN 1
                       WHEN 'confirmed' THEN 2
                       WHEN 'pending' THEN 3
                       WHEN 'completed' THEN 4
                       ELSE 5
                     END,
                     b.created_at DESC`,
          [user.id]
        );

        bookings = res.rows.map((r) => ({
          id: r.id,
          providerId: r.provider_id,
          serviceId: r.service_id,
          bookingDate: toDatePart(r.booking_date),
          bookingTime: toTimePart(r.booking_time),
          address: r.address,
          problemDescription: r.problem_description,
          estimatedPrice: Number(r.estimated_price) || 0,
          status: r.status,
          paymentStatus: r.payment_status,
          startOtp: r.status === 'confirmed' ? r.start_otp : null,
          isUrgent: Boolean(r.is_urgent),
          serviceName: r.service_name,
          categoryName: r.category_name,
          serviceIcon: r.service_icon || '🔧',
          providerName: r.provider_name,
          providerPhone:
            r.status === 'confirmed' || r.status === 'in_progress' || r.status === 'completed'
              ? r.provider_phone
              : null,
        }));
      }
    }
  } catch (err) {
    console.error('[LocalFix v2] /customer/bookings error:', err);
  }

  if (inactiveUser) {
    redirect('/login');
  }
  if (user.role !== 'customer') {
    redirect(dashboardPathForRole(user.role));
  }

  return <CustomerBookingsClient initialBookings={bookings} justBooked={justBooked} />;
}
