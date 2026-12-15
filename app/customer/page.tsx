import React from 'react';
import { redirect } from 'next/navigation';
import {
  CustomerDashboardClient,
  type ActiveBookingHighlight,
  type SavedProSummary,
} from '@/components/CustomerDashboardClient';
import { dashboardPathForRole, getSessionUser, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions } from '@/lib/db';
import { toDatePart, toTimePart } from '@/lib/validation';
import type { BookingStatus } from '@/lib/schema-types';

export const dynamic = 'force-dynamic';

export default async function CustomerDashboardPage() {
  const session = await getSessionUser();
  if (!session) {
    redirect('/login');
  }

  let user = session;
  let inactiveUser = false;
  const stats = { total: 0, active: 0, completed: 0, saved: 0 };
  let activeBooking: ActiveBookingHighlight | null = null;
  let savedPros: SavedProSummary[] = [];

  try {
    const verified = await getVerifiedActiveUser();
    if (!verified) {
      inactiveUser = true;
    } else {
      user = verified;
      if (user.role === 'customer') {
        await ensureCoreExtensions();

        const favPromise = dbQuery<{
          provider_id: number;
          name: string;
          service_area: string | null;
          city: string | null;
          is_online: boolean;
          rating: string;
          min_price: string | null;
        }>(
          `SELECT pp.id AS provider_id,
                  u.name,
                  pp.service_area,
                  pp.city,
                  COALESCE(pp.is_online, FALSE) AS is_online,
                  COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.provider_id = pp.id), 0) AS rating,
                  (SELECT MIN(ps.price) FROM public.provider_services ps WHERE ps.provider_id = pp.id) AS min_price
             FROM public.favorite_providers fp
             JOIN public.provider_profiles pp ON pp.id = fp.provider_id
             JOIN public.users u ON u.id = pp.user_id
            WHERE fp.customer_id = $1
              AND pp.verification_status = 'verified'
              AND u.status = 'active'
            ORDER BY fp.created_at DESC
            LIMIT 6`,
          [user.id]
        ).catch(() => null);

        const [aggRes, nextRes, favRes] = await Promise.all([
          dbQuery<{ total: string; active: string; completed: string }>(
            `SELECT COUNT(*) AS total,
                    COALESCE(SUM(CASE WHEN status IN ('pending','confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS active,
                    COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completed
               FROM public.bookings
              WHERE customer_id = $1`,
            [user.id]
          ),
          dbQuery<{
            id: number;
            service_name: string;
            service_icon: string;
            provider_name: string;
            booking_date: string;
            booking_time: string;
            estimated_price: string;
            status: BookingStatus;
            address: string;
            start_otp: string | null;
            is_urgent: boolean;
          }>(
            `SELECT b.id,
                    s.name AS service_name,
                    COALESCE(c.icon, '🔧') AS service_icon,
                    pu.name AS provider_name,
                    TO_CHAR(b.booking_date, 'YYYY-MM-DD') AS booking_date,
                    b.booking_time::text AS booking_time,
                    b.estimated_price,
                    b.status,
                    b.address,
                    b.start_otp,
                    COALESCE(b.is_urgent, FALSE) AS is_urgent
               FROM public.bookings b
               JOIN public.services s ON s.id = b.service_id
               JOIN public.service_categories c ON c.id = s.category_id
               JOIN public.provider_profiles pp ON pp.id = b.provider_id
               JOIN public.users pu ON pu.id = pp.user_id
              WHERE b.customer_id = $1
                AND b.status IN ('pending','confirmed','in_progress')
              ORDER BY CASE b.status
                         WHEN 'in_progress' THEN 1
                         WHEN 'confirmed' THEN 2
                         ELSE 3
                       END,
                       b.booking_date ASC,
                       b.booking_time ASC
              LIMIT 1`,
            [user.id]
          ),
          favPromise,
        ]);

        const agg = aggRes.rows[0];
        if (agg) {
          stats.total = Number(agg.total) || 0;
          stats.active = Number(agg.active) || 0;
          stats.completed = Number(agg.completed) || 0;
        }

        const row = nextRes.rows[0];
        if (row) {
          activeBooking = {
            id: row.id,
            serviceName: row.service_name,
            serviceIcon: row.service_icon || '🔧',
            providerName: row.provider_name,
            bookingDate: toDatePart(row.booking_date),
            bookingTime: toTimePart(row.booking_time),
            estimatedPrice: Number(row.estimated_price) || 0,
            status: row.status,
            address: row.address,
            startOtp: row.status === 'confirmed' ? row.start_otp : null,
            isUrgent: Boolean(row.is_urgent),
          };
        }

        if (favRes) {
          savedPros = favRes.rows.map((f) => ({
            providerId: f.provider_id,
            name: f.name,
            area: f.service_area || f.city || 'Dhaka',
            isOnline: Boolean(f.is_online),
            rating: Math.round((Number(f.rating) || 0) * 10) / 10,
            minPrice: f.min_price !== null ? Number(f.min_price) : null,
          }));
          stats.saved = savedPros.length;
        }
      }
    }
  } catch (err) {
    console.error('[LocalFix v2] /customer dashboard error:', err);
  }

  if (inactiveUser) {
    redirect('/login');
  }
  if (user.role !== 'customer') {
    redirect(dashboardPathForRole(user.role));
  }

  return (
    <CustomerDashboardClient
      user={user}
      stats={stats}
      activeBooking={activeBooking}
      savedPros={savedPros}
    />
  );
}
