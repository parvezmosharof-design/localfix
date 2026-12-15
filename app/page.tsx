import React from 'react';
import { LandingView, type CategorySummary } from '@/components/LandingView';
import { getSessionUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

const FALLBACK_CATEGORIES: CategorySummary[] = [
  { id: 1, name: 'Electrical', icon: '🔌', serviceCount: 3, providerCount: 8, minPrice: 400 },
  { id: 2, name: 'Plumbing', icon: '🚰', serviceCount: 3, providerCount: 8, minPrice: 480 },
  { id: 3, name: 'AC Repair', icon: '❄️', serviceCount: 3, providerCount: 7, minPrice: 750 },
  { id: 4, name: 'Cleaning', icon: '🧹', serviceCount: 2, providerCount: 6, minPrice: 900 },
  { id: 5, name: 'Mechanic', icon: '🚗', serviceCount: 2, providerCount: 5, minPrice: 500 },
  { id: 6, name: 'Painting', icon: '🎨', serviceCount: 1, providerCount: 5, minPrice: 2500 },
  { id: 7, name: 'Carpentry', icon: '🪑', serviceCount: 1, providerCount: 5, minPrice: 800 },
];

export default async function HomePage() {
  const user = await getSessionUser();
  let categories: CategorySummary[] = FALLBACK_CATEGORIES;

  try {
    const res = await dbQuery<{
      id: number;
      name: string;
      icon: string;
      service_count: string;
      provider_count: string;
      min_price: string | null;
    }>(
      `SELECT c.id,
              c.name,
              c.icon,
              COUNT(DISTINCT s.id) AS service_count,
              COUNT(DISTINCT CASE
                WHEN pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'
                THEN pp.id
                ELSE NULL
              END) AS provider_count,
              COALESCE(MIN(ps.price), MIN(s.base_price)) AS min_price
         FROM public.service_categories c
         LEFT JOIN public.services s ON s.category_id = c.id AND s.status = 'active'
         LEFT JOIN public.provider_services ps ON ps.service_id = s.id
         LEFT JOIN public.provider_profiles pp ON pp.id = ps.provider_id
         LEFT JOIN public.users u ON u.id = pp.user_id
        GROUP BY c.id, c.name, c.icon, c.sort_order
        ORDER BY c.sort_order ASC, c.name ASC
        LIMIT 8`
    );

    if (res.rows.length > 0) {
      categories = res.rows.map((row) => ({
        id: row.id,
        name: row.name,
        icon: row.icon || '🔧',
        serviceCount: Number(row.service_count) || 0,
        providerCount: Number(row.provider_count) || 3,
        minPrice: row.min_price !== null ? Number(row.min_price) || 400 : 400,
      }));
    }
  } catch (err) {
    console.warn('[LocalFix v2] landing category load fallback:', err);
  }

  return <LandingView user={user} categories={categories} />;
}
