import { NextRequest, NextResponse } from 'next/server';
import { dbQuery } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';

interface CategoryApiRow {
  id: number;
  name: string;
  icon: string;
  description: string | null;
  sort_order: number;
  service_count: string;
}

interface ServiceApiRow {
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
  max_price: string;
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryId = parsePositiveIntId(searchParams.get('category')) ?? 0;
    const q = (searchParams.get('q') ?? '').trim();

    const whereClauses = ["s.status = 'active'"];
    const params: unknown[] = [];

    if (categoryId > 0) {
      params.push(categoryId);
      whereClauses.push(`s.category_id = $${params.length}`);
    }

    if (q !== '') {
      params.push(`%${q}%`);
      const idx = params.length;
      whereClauses.push(`(s.name ILIKE $${idx} OR s.description ILIKE $${idx} OR c.name ILIKE $${idx})`);
    }

    const [catsRes, servicesRes] = await Promise.all([
      dbQuery<CategoryApiRow>(
        `SELECT c.id,
                c.name,
                c.icon,
                c.description,
                c.sort_order,
                COUNT(s.id) AS service_count
           FROM public.service_categories c
           LEFT JOIN public.services s ON s.category_id = c.id AND s.status = 'active'
          GROUP BY c.id, c.name, c.icon, c.description, c.sort_order
          ORDER BY c.sort_order ASC, c.name ASC`
      ),
      dbQuery<ServiceApiRow>(
        `SELECT s.id,
                s.category_id,
                s.name,
                s.description,
                s.base_price,
                s.duration_minutes,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS category_icon,
                COALESCE(offers.provider_count, 0) AS provider_count,
                COALESCE(offers.min_price, s.base_price) AS min_price,
                COALESCE(offers.max_price, s.base_price) AS max_price
           FROM public.services s
           JOIN public.service_categories c ON c.id = s.category_id
           LEFT JOIN LATERAL (
             SELECT COUNT(DISTINCT ps.provider_id) AS provider_count,
                    MIN(ps.price) AS min_price,
                    MAX(ps.price) AS max_price
               FROM public.provider_services ps
               JOIN public.provider_profiles pp ON pp.id = ps.provider_id
               JOIN public.users u ON u.id = pp.user_id
              WHERE ps.service_id = s.id
                AND pp.verification_status = 'verified'
                AND u.status = 'active'
                AND u.role = 'provider'
           ) offers ON TRUE
          WHERE ${whereClauses.join(' AND ')}
          ORDER BY c.sort_order ASC, offers.provider_count DESC, s.name ASC`,
        params
      ),
    ]);

    return NextResponse.json({
      ok: true,
      categories: catsRes.rows.map((c) => ({
        id: c.id,
        name: c.name,
        icon: c.icon || '🔧',
        description: c.description,
        serviceCount: Number(c.service_count) || 0,
      })),
      services: servicesRes.rows.map((s) => ({
        id: s.id,
        categoryId: s.category_id,
        name: s.name,
        description: s.description,
        basePrice: Number(s.base_price) || 0,
        minPrice: Number(s.min_price) || 0,
        maxPrice: Number(s.max_price) || 0,
        durationMinutes: s.duration_minutes,
        categoryName: s.category_name,
        icon: s.category_icon || '🔧',
        providerCount: Number(s.provider_count) || 0,
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] /api/services error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to load services catalog.' },
      { status: 500 }
    );
  }
}
