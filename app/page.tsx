import React from 'react';
import { LandingView, type CategorySummary } from '@/components/LandingView';
import { getSessionUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export const dynamic = 'force-dynamic';

const FALLBACK_CATEGORIES: CategorySummary[] = [
  { id: 1, name: 'Electrical', icon: '🔌', serviceCount: 3 },
  { id: 2, name: 'Plumbing', icon: '🚰', serviceCount: 3 },
  { id: 3, name: 'AC Repair', icon: '❄️', serviceCount: 3 },
  { id: 4, name: 'Cleaning', icon: '🧹', serviceCount: 2 },
  { id: 5, name: 'Mechanic', icon: '🚗', serviceCount: 2 },
  { id: 6, name: 'Painting', icon: '🎨', serviceCount: 1 },
  { id: 7, name: 'Carpentry', icon: '🪑', serviceCount: 1 },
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
    }>(
      `SELECT c.id, c.name, c.icon, COUNT(s.id) AS service_count
         FROM public.service_categories c
         LEFT JOIN public.services s ON s.category_id = c.id AND s.status = 'active'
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
      }));
    }
  } catch (err) {
    console.warn('[LocalFix v2] landing category load fallback:', err);
  }

  return <LandingView user={user} categories={categories} />;
}
