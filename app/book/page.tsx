import React from 'react';
import {
  BookPageClient,
  type BookCategoryOption,
  type BookServiceOption,
} from '@/components/BookPageClient';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; service?: string; provider?: string; mode?: string }>;
}) {
  const sp = await searchParams;
  const initialCategoryId = parsePositiveIntId(sp.category) ?? 0;
  const initialServiceId = parsePositiveIntId(sp.service) ?? 0;
  const initialProviderId = parsePositiveIntId(sp.provider) ?? 0;
  const initialMode = sp.mode === 'open' ? 'open' : 'direct';

  const user = await getVerifiedActiveUser().catch(() => null);
  const savedPhone = user?.phone ?? '';
  let savedAddress = '';
  let categories: BookCategoryOption[] = [];
  let services: BookServiceOption[] = [];

  try {
    const cpPromise =
      user?.role === 'customer'
        ? dbQuery<{ address: string | null; city: string | null }>(
            'SELECT address, city FROM public.customer_profiles WHERE user_id = $1 LIMIT 1',
            [user.id]
          ).catch(() => null)
        : Promise.resolve(null);

    const [catsRes, svcsRes, cpRes] = await Promise.all([
      dbQuery<{ id: number; name: string; icon: string }>(
        `SELECT id, name, COALESCE(icon, '🔧') AS icon
           FROM public.service_categories
          ORDER BY sort_order ASC, name ASC`
      ),
      dbQuery<{
        id: number;
        category_id: number;
        name: string;
        base_price: string;
        category_name: string;
        category_icon: string;
      }>(
        `SELECT s.id,
                s.category_id,
                s.name,
                s.base_price,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS category_icon
           FROM public.services s
           JOIN public.service_categories c ON c.id = s.category_id
          WHERE s.status = 'active'
          ORDER BY c.sort_order ASC, s.name ASC`
      ),
      cpPromise,
    ]);

    categories = catsRes.rows.map((c) => ({
      id: c.id,
      name: c.name,
      icon: c.icon || '🔧',
    }));

    services = svcsRes.rows.map((s) => ({
      id: s.id,
      categoryId: s.category_id,
      name: s.name,
      categoryName: s.category_name,
      icon: s.category_icon || '🔧',
      basePrice: Number(s.base_price) || 0,
    }));

    const cp = cpRes?.rows[0];
    if (cp) {
      savedAddress = [cp.address, cp.city].filter(Boolean).join(', ');
    }
  } catch (err) {
    console.error('[LocalFix v2] /book load error:', err);
  }

  return (
    <BookPageClient
      user={user}
      categories={categories}
      services={services}
      initialCategoryId={initialCategoryId}
      initialServiceId={initialServiceId}
      initialProviderId={initialProviderId}
      initialMode={initialMode}
      savedAddress={savedAddress}
      savedPhone={savedPhone}
    />
  );
}
