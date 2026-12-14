import React from 'react';
import {
  ServicesCatalogueClient,
  type ServiceCatalogItem,
  type ServiceCategoryItem,
} from '@/components/ServicesCatalogueClient';
import { dbQuery } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const initialCategoryId = parsePositiveIntId(sp.category) ?? 0;
  const initialQuery = (sp.q ?? '').trim();

  let categories: ServiceCategoryItem[] = [];
  let services: ServiceCatalogItem[] = [];

  try {
    const [catsRes, svcsRes] = await Promise.all([
      dbQuery<{ id: number; name: string; icon: string; service_count: string }>(
        `SELECT c.id, c.name, COALESCE(c.icon, '🔧') AS icon, COUNT(s.id) AS service_count
           FROM public.service_categories c
           LEFT JOIN public.services s ON s.category_id = c.id AND s.status = 'active'
          GROUP BY c.id, c.name, c.icon, c.sort_order
          ORDER BY c.sort_order ASC, c.name ASC`
      ),
      dbQuery<{
        id: number;
        category_id: number;
        name: string;
        description: string | null;
        base_price: string;
        duration_minutes: number;
        category_name: string;
        category_icon: string;
        provider_count: string;
        min_price: string;
      }>(
        `SELECT s.id,
                s.category_id,
                s.name,
                s.description,
                s.base_price,
                s.duration_minutes,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS category_icon,
                COALESCE(offers.provider_count, 0) AS provider_count,
                COALESCE(offers.min_price, s.base_price) AS min_price
           FROM public.services s
           JOIN public.service_categories c ON c.id = s.category_id
           LEFT JOIN LATERAL (
             SELECT COUNT(DISTINCT ps.provider_id) AS provider_count,
                    MIN(ps.price) AS min_price
               FROM public.provider_services ps
               JOIN public.provider_profiles pp ON pp.id = ps.provider_id
               JOIN public.users u ON u.id = pp.user_id
              WHERE ps.service_id = s.id
                AND pp.verification_status = 'verified'
                AND u.status = 'active'
                AND u.role = 'provider'
           ) offers ON TRUE
          WHERE s.status = 'active'
          ORDER BY c.sort_order ASC, offers.provider_count DESC, s.name ASC`
      ),
    ]);

    categories = catsRes.rows.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon || '🔧',
      serviceCount: Number(c.service_count) || 0,
    }));

    services = svcsRes.rows.map((s) => ({
      id: s.id,
      categoryId: s.category_id,
      name: s.name,
      description: s.description,
      basePrice: Number(s.base_price) || 0,
      minPrice: Number(s.min_price) || 0,
      durationMinutes: s.duration_minutes,
      categoryName: s.category_name,
      icon: s.category_icon || '🔧',
      providerCount: Number(s.provider_count) || 0,
    }));
  } catch (err) {
    console.error('[LocalFix v2] /services page query error:', err);
  }

  return (
    <ServicesCatalogueClient
      categories={categories}
      services={services}
      initialCategoryId={initialCategoryId}
      initialQuery={initialQuery}
    />
  );
}
