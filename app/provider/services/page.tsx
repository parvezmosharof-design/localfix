import React from 'react';
import { redirect } from 'next/navigation';
import {
  ProviderServicesClient,
  type ProviderCatalogServiceItem,
  type ProviderOfferedServiceItem,
} from '@/components/ProviderServicesClient';
import { dashboardPathForRole, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';

export const dynamic = 'force-dynamic';

export default async function ProviderServicesPage() {
  const user = await getVerifiedActiveUser();
  if (!user) {
    redirect('/login');
  }
  if (user.role !== 'provider') {
    redirect(dashboardPathForRole(user.role));
  }

  const profile = await getOrCreateProviderProfile(user.id);
  let offered: ProviderOfferedServiceItem[] = [];
  let catalog: ProviderCatalogServiceItem[] = [];

  try {
    const [offeredRes, catalogRes] = await Promise.all([
      dbQuery<{
        service_id: number;
        price: string;
        name: string;
        base_price: string;
        duration_minutes: number;
        category_name: string;
        category_icon: string;
        completed_jobs: string;
        active_bookings: string;
      }>(
        `SELECT ps.service_id,
                ps.price,
                s.name,
                s.base_price,
                s.duration_minutes,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS category_icon,
                (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = $1 AND b.service_id = ps.service_id AND b.status = 'completed') AS completed_jobs,
                (SELECT COUNT(*) FROM public.bookings b WHERE b.provider_id = $1 AND b.service_id = ps.service_id AND b.status IN ('pending','confirmed','in_progress')) AS active_bookings
           FROM public.provider_services ps
           JOIN public.services s ON s.id = ps.service_id
           JOIN public.service_categories c ON c.id = s.category_id
          WHERE ps.provider_id = $1
          ORDER BY c.sort_order ASC, s.name ASC`,
        [profile.id]
      ),
      dbQuery<{
        id: number;
        name: string;
        base_price: string;
        duration_minutes: number;
        category_name: string;
        category_icon: string;
      }>(
        `SELECT s.id,
                s.name,
                s.base_price,
                s.duration_minutes,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS category_icon
           FROM public.services s
           JOIN public.service_categories c ON c.id = s.category_id
          WHERE s.status = 'active'
          ORDER BY c.sort_order ASC, s.name ASC`
      ),
    ]);

    offered = offeredRes.rows.map((r) => ({
      serviceId: r.service_id,
      name: r.name,
      price: Number(r.price) || 0,
      basePrice: Number(r.base_price) || 0,
      durationMinutes: r.duration_minutes,
      categoryName: r.category_name,
      icon: r.category_icon || '🔧',
      completedJobs: Number(r.completed_jobs) || 0,
      activeBookings: Number(r.active_bookings) || 0,
    }));

    catalog = catalogRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      basePrice: Number(r.base_price) || 0,
      durationMinutes: r.duration_minutes,
      categoryName: r.category_name,
      icon: r.category_icon || '🔧',
    }));
  } catch (err) {
    console.error('[LocalFix v2] /provider/services load error:', err);
  }

  return <ProviderServicesClient initialOffered={offered} catalog={catalog} />;
}
