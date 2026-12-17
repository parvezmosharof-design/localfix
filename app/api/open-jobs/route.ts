import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { toFiniteCoord } from '@/lib/locations';
import {
  loadCustomerOpenJobs,
  loadNearbyOpenJobsForProvider,
  normalizePreferredTime,
  resolveAreaCenter,
  type OpenJobRequestItem,
} from '@/lib/open-jobs-data';
import {
  isValidIsoCalendarDate,
  parsePositiveIntId,
  toDatePart,
  toIsoStringSafe,
  toTimePart,
} from '@/lib/validation';

export async function GET(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const scope = (searchParams.get('scope') ?? 'mine').trim().toLowerCase();

    if (scope === 'nearby') {
      if (user.role !== 'provider') {
        return NextResponse.json(
          { ok: false, error: 'Provider account required for nearby job radar.' },
          { status: 403 }
        );
      }
      const data = await loadNearbyOpenJobsForProvider(
        user.id,
        searchParams.get('lat'),
        searchParams.get('lng')
      );
      return NextResponse.json({ ok: true, ...data });
    }

    if (user.role !== 'customer') {
      return NextResponse.json(
        { ok: false, error: 'Customer account required.' },
        { status: 403 }
      );
    }

    const jobs = await loadCustomerOpenJobs(user.id);
    return NextResponse.json({ ok: true, jobs });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/open-jobs error:', err);
    return NextResponse.json({ ok: false, error: 'Could not load open jobs.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser(['customer']);
    if (!user) {
      return NextResponse.json(
        { ok: false, error: 'Please sign in as a customer to post an open job.' },
        { status: 401 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ ok: false, error: 'Invalid request body.' }, { status: 400 });
    }

    const serviceId = parsePositiveIntId(body.serviceId);
    const rawBudget = Number(body.budgetBdt);
    const budgetBdt = Number.isFinite(rawBudget) ? Math.round(rawBudget) : 0;
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const rawArea = typeof body.area === 'string' ? body.area.trim() : '';
    const areaInfo = resolveAreaCenter(rawArea || 'Dhaka');
    const area = (rawArea || areaInfo.area).slice(0, 80);
    const lat = toFiniteCoord(body.lat ?? body.latitude, -90, 90) ?? areaInfo.lat;
    const lng = toFiniteCoord(body.lng ?? body.longitude, -180, 180) ?? areaInfo.lng;
    const preferredDate = typeof body.preferredDate === 'string' ? body.preferredDate.trim() : '';
    const preferredTime = normalizePreferredTime(body.preferredTime);
    const allowInstantAccept =
      body.allowInstantAccept === undefined ? true : Boolean(body.allowInstantAccept);
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';

    if (!serviceId) {
      return NextResponse.json({ ok: false, error: 'Please select a service.' }, { status: 400 });
    }
    if (!Number.isInteger(budgetBdt) || budgetBdt < 100 || budgetBdt > 100_000) {
      return NextResponse.json(
        { ok: false, error: 'Budget must be between ৳100 and ৳100,000.' },
        { status: 400 }
      );
    }
    if (description.length < 5 || description.length > 1200) {
      return NextResponse.json(
        { ok: false, error: 'Please describe the problem (5 to 1200 characters).' },
        { status: 400 }
      );
    }
    if (address.length < 3 || address.length > 300) {
      return NextResponse.json(
        { ok: false, error: 'Please enter your complete street/house address.' },
        { status: 400 }
      );
    }
    if (!isValidIsoCalendarDate(preferredDate) || !preferredTime) {
      return NextResponse.json(
        { ok: false, error: 'Please select a valid date and time.' },
        { status: 400 }
      );
    }

    await ensureCoreExtensions();

    const created = await withTransaction(async (client) => {
      const svcRes = await client.query<{
        id: number;
        name: string;
        category_id: number;
        category_name: string;
        category_icon: string;
        base_price: string;
      }>(
        `SELECT s.id,
                s.name,
                s.category_id,
                c.name AS category_name,
                COALESCE(c.icon, '🔧') AS category_icon,
                s.base_price
           FROM public.services s
           JOIN public.service_categories c ON c.id = s.category_id
          WHERE s.id = $1
            AND s.status = 'active'
          LIMIT 1`,
        [serviceId]
      );

      const svc = svcRes.rows[0];
      if (!svc) {
        return { notFound: true as const };
      }

      const ins = await client.query<{
        id: number;
        preferred_date: unknown;
        preferred_time: unknown;
        created_at: unknown;
        updated_at: unknown;
      }>(
        `INSERT INTO public.open_job_requests
           (customer_id, service_id, budget_bdt, description, address, area, lat, lng,
            preferred_date, preferred_time, allow_instant_accept, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10, $11, 'open')
         RETURNING id, preferred_date, preferred_time, created_at, updated_at`,
        [
          user.id,
          svc.id,
          budgetBdt,
          description,
          address,
          area,
          lat,
          lng,
          preferredDate,
          preferredTime,
          allowInstantAccept,
        ]
      );

      if (phone !== '' && /^[0-9+\-\s]{6,20}$/.test(phone)) {
        await client.query('UPDATE public.users SET phone = $1 WHERE id = $2', [phone, user.id]);
      }

      const row = ins.rows[0];
      const job: OpenJobRequestItem = {
        id: row.id,
        customerId: user.id,
        customerName: user.name,
        serviceId: svc.id,
        serviceName: svc.name,
        categoryId: svc.category_id,
        categoryName: svc.category_name,
        serviceIcon: svc.category_icon || '🔧',
        basePriceBdt: Math.round(Number(svc.base_price) || 0),
        budgetBdt,
        description,
        address,
        area,
        lat,
        lng,
        preferredDate: toDatePart(row.preferred_date) || preferredDate,
        preferredTime: toTimePart(row.preferred_time) || preferredTime,
        allowInstantAccept,
        status: 'open',
        matchedBookingId: null,
        createdAt: toIsoStringSafe(row.created_at),
        updatedAt: toIsoStringSafe(row.updated_at),
        offerCount: 0,
        offers: [],
      };

      return { notFound: false as const, job };
    });

    if (created.notFound) {
      return NextResponse.json(
        { ok: false, error: 'Selected service was not found or is inactive.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, job: created.job }, { status: 201 });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/open-jobs error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not post open job request.' },
      { status: 500 }
    );
  }
}
