import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';
import { parsePositiveIntId } from '@/lib/validation';

interface OfferedServiceRow {
  service_id: number;
  price: string;
  name: string;
  base_price: string;
  duration_minutes: number;
  category_name: string;
  category_icon: string;
  completed_jobs: string;
  active_bookings: string;
}

interface CatalogServiceRow {
  id: number;
  name: string;
  base_price: string;
  duration_minutes: number;
  category_name: string;
  category_icon: string;
}

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'provider') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const profile = await getOrCreateProviderProfile(user.id);

    const [offeredRes, catalogRes] = await Promise.all([
      dbQuery<OfferedServiceRow>(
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
      dbQuery<CatalogServiceRow>(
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

    return NextResponse.json({
      ok: true,
      offered: offeredRes.rows.map((r) => ({
        serviceId: r.service_id,
        name: r.name,
        price: Number(r.price) || 0,
        basePrice: Number(r.base_price) || 0,
        durationMinutes: r.duration_minutes,
        categoryName: r.category_name,
        icon: r.category_icon || '🔧',
        completedJobs: Number(r.completed_jobs) || 0,
        activeBookings: Number(r.active_bookings) || 0,
      })),
      catalog: catalogRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        basePrice: Number(r.base_price) || 0,
        durationMinutes: r.duration_minutes,
        categoryName: r.category_name,
        icon: r.category_icon || '🔧',
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/provider/services error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load services.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'provider') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as {
      serviceId?: unknown;
      price?: unknown;
    } | null;

    const serviceId = parsePositiveIntId(body?.serviceId);
    const price = Number(body?.price);

    if (!serviceId) {
      return NextResponse.json({ ok: false, error: 'Please select a valid service.' }, { status: 400 });
    }
    if (!Number.isFinite(price) || price <= 0 || price > 1_000_000) {
      return NextResponse.json(
        { ok: false, error: 'Enter a valid price between 1 and 1,000,000 BDT.' },
        { status: 400 }
      );
    }

    const svcCheck = await dbQuery<{ id: number; name: string }>(
      "SELECT id, name FROM public.services WHERE id = $1 AND status = 'active' LIMIT 1",
      [serviceId]
    );
    if (!svcCheck.rows[0]) {
      return NextResponse.json({ ok: false, error: 'Service not found or inactive.' }, { status: 404 });
    }

    const profile = await getOrCreateProviderProfile(user.id);
    const cleanPrice = Number(price.toFixed(2));

    await dbQuery(
      `INSERT INTO public.provider_services (provider_id, service_id, price)
       VALUES ($1, $2, $3)
       ON CONFLICT (provider_id, service_id) DO UPDATE SET price = EXCLUDED.price`,
      [profile.id, serviceId, cleanPrice]
    );

    return NextResponse.json({
      ok: true,
      serviceId,
      price: cleanPrice,
      name: svcCheck.rows[0].name,
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/provider/services error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to save service price.' }, { status: 500 });
  }
}
