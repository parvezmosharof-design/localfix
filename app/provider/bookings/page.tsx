import React from 'react';
import { redirect } from 'next/navigation';
import {
  ProviderBookingsClient,
  type ProviderBookingListItem,
} from '@/components/ProviderBookingsClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { haversineKm, resolveProviderCoords, toFiniteCoord } from '@/lib/locations';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { BookingStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function ProviderBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>;
}) {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'provider') {
    redirect(dashboardPathForRole(user.role));
  }

  const sp = await searchParams;
  const rawFilter = sp.filter ?? 'all';
  const initialFilter =
    rawFilter === 'pending' || rawFilter === 'active' || rawFilter === 'completed'
      ? rawFilter
      : 'all';

  const profile = await getOrCreateProviderProfile(user.id);
  const proCoords = resolveProviderCoords({
    providerId: profile.id,
    currentLat: profile.current_lat,
    currentLng: profile.current_lng,
    baseLat: profile.latitude,
    baseLng: profile.longitude,
    serviceArea: profile.service_area,
    city: profile.city,
    address: profile.address,
  });

  let bookings: ProviderBookingListItem[] = [];
  try {
    const res = await dbQuery<{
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
      payment_status: string;
      provider_note: string | null;
      service_name: string;
      service_icon: string;
      category_name: string;
      duration_minutes: number;
      customer_name: string;
      customer_phone: string | null;
    }>(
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
        WHERE b.provider_id = $1
        ORDER BY CASE b.status
                   WHEN 'pending' THEN 1
                   WHEN 'in_progress' THEN 2
                   WHEN 'confirmed' THEN 3
                   WHEN 'completed' THEN 4
                   ELSE 5
                 END,
                 b.booking_date ASC, b.booking_time ASC`,
      [profile.id]
    );

    bookings = res.rows.map((r) => {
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
    });
  } catch (err) {
    console.error('[LocalFix v2] /provider/bookings error:', err);
  }

  return <ProviderBookingsClient initialBookings={bookings} initialFilter={initialFilter} />;
}
