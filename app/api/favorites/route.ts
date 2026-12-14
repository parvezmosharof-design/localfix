import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';

interface FavoriteRow {
  provider_id: number;
  name: string;
  service_area: string | null;
  city: string | null;
  is_online: boolean;
  rating: string;
  review_count: string;
  min_price: string | null;
  default_service_id: number | null;
}

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    try {
      const res = await dbQuery<FavoriteRow>(
        `SELECT pp.id AS provider_id,
                u.name,
                pp.service_area,
                pp.city,
                COALESCE(pp.is_online, FALSE) AS is_online,
                COALESCE((SELECT AVG(r.rating) FROM public.reviews r WHERE r.provider_id = pp.id), 0) AS rating,
                (SELECT COUNT(*) FROM public.reviews r WHERE r.provider_id = pp.id) AS review_count,
                (SELECT MIN(ps.price)
                   FROM public.provider_services ps
                   JOIN public.services sv ON sv.id = ps.service_id AND sv.status = 'active'
                  WHERE ps.provider_id = pp.id) AS min_price,
                (SELECT ps.service_id
                   FROM public.provider_services ps
                   JOIN public.services sv ON sv.id = ps.service_id AND sv.status = 'active'
                  WHERE ps.provider_id = pp.id
                  ORDER BY ps.price ASC
                  LIMIT 1) AS default_service_id
           FROM public.favorite_providers fp
           JOIN public.provider_profiles pp ON pp.id = fp.provider_id
           JOIN public.users u ON u.id = pp.user_id
          WHERE fp.customer_id = $1
            AND pp.verification_status = 'verified'
            AND u.status = 'active'
          ORDER BY fp.created_at DESC`,
        [user.id]
      );

      return NextResponse.json({
        ok: true,
        favorites: res.rows.map((r) => ({
          providerId: r.provider_id,
          name: r.name,
          area: r.service_area || r.city || 'Dhaka',
          isOnline: Boolean(r.is_online),
          rating: Math.round((Number(r.rating) || 0) * 10) / 10,
          reviewCount: Number(r.review_count) || 0,
          minPrice: r.min_price !== null ? Number(r.min_price) : null,
          defaultServiceId: r.default_service_id,
        })),
      });
    } catch {
      // Missing optional table fallback.
      return NextResponse.json({ ok: true, favorites: [] });
    }
  } catch (err) {
    console.error('[LocalFix v2] GET /api/favorites error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load saved pros.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Please sign in to save providers.' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json({ ok: false, error: 'Only customers can save providers.' }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as { providerId?: unknown } | null;
    const providerId = parsePositiveIntId(body?.providerId);
    if (!providerId) {
      return NextResponse.json({ ok: false, error: 'Invalid provider.' }, { status: 400 });
    }

    const existing = await dbQuery<{ provider_id: number }>(
      'SELECT provider_id FROM public.favorite_providers WHERE customer_id = $1 AND provider_id = $2',
      [user.id, providerId]
    );

    if (existing.rows.length > 0) {
      await dbQuery(
        'DELETE FROM public.favorite_providers WHERE customer_id = $1 AND provider_id = $2',
        [user.id, providerId]
      );
      return NextResponse.json({ ok: true, saved: false, providerId });
    }

    const proCheck = await dbQuery<{ id: number }>(
      'SELECT id FROM public.provider_profiles WHERE id = $1 LIMIT 1',
      [providerId]
    );
    if (proCheck.rows.length === 0) {
      return NextResponse.json({ ok: false, error: 'Provider not found.' }, { status: 404 });
    }

    await dbQuery(
      `INSERT INTO public.favorite_providers (customer_id, provider_id)
       VALUES ($1, $2)
       ON CONFLICT (customer_id, provider_id) DO NOTHING`,
      [user.id, providerId]
    );
    return NextResponse.json({ ok: true, saved: true, providerId });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/favorites error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update saved providers right now.' },
      { status: 500 }
    );
  }
}
