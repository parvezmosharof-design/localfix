import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { parsePositiveIntId, toIsoStringSafe } from '@/lib/validation';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser(['provider']);
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Provider authentication required.' }, { status: 401 });
    }

    const { id } = await context.params;
    const requestId = parsePositiveIntId(id);
    if (!requestId) {
      return NextResponse.json({ ok: false, error: 'Invalid open job ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ ok: false, error: 'Invalid request body.' }, { status: 400 });
    }

    const rawPrice = Number(body.offeredPriceBdt);
    const offeredPriceBdt = Number.isFinite(rawPrice) ? Math.round(rawPrice) : 0;
    const rawEta = body.etaMinutes === undefined ? 30 : Number(body.etaMinutes);
    const etaMinutes = Number.isFinite(rawEta) ? Math.round(rawEta) : 30;
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : '';

    if (!Number.isInteger(offeredPriceBdt) || offeredPriceBdt < 100 || offeredPriceBdt > 100_000) {
      return NextResponse.json(
        { ok: false, error: 'Offer price must be between ৳100 and ৳100,000.' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(etaMinutes) || etaMinutes < 5 || etaMinutes > 480) {
      return NextResponse.json(
        { ok: false, error: 'Arrival ETA must be between 5 and 480 minutes.' },
        { status: 400 }
      );
    }

    await ensureCoreExtensions();

    const result = await withTransaction(async (client) => {
      const provRes = await client.query<{
        id: number;
        verification_status: string;
        user_status: string;
      }>(
        `SELECT pp.id, pp.verification_status, u.status AS user_status
           FROM public.provider_profiles pp
           JOIN public.users u ON u.id = pp.user_id
          WHERE pp.user_id = $1
          LIMIT 1`,
        [user.id]
      );

      const prov = provRes.rows[0];
      if (!prov || prov.user_status !== 'active') {
        return { error: 'Provider account is not active.', status: 403 as const };
      }
      if (prov.verification_status !== 'verified') {
        return {
          error: 'Your provider profile must be verified before sending offers.',
          status: 403 as const,
        };
      }

      const reqRes = await client.query<{
        id: number;
        customer_id: number;
        status: string;
        service_name: string;
      }>(
        `SELECT r.id, r.customer_id, r.status, s.name AS service_name
           FROM public.open_job_requests r
           JOIN public.services s ON s.id = r.service_id
          WHERE r.id = $1
            FOR UPDATE OF r`,
        [requestId]
      );

      const job = reqRes.rows[0];
      if (!job) {
        return { error: 'Open job request not found.', status: 404 as const };
      }
      if (job.customer_id === user.id) {
        return { error: 'Cannot send an offer to your own job.', status: 400 as const };
      }
      if (job.status !== 'open') {
        return {
          error: 'This open job request has already been matched or cancelled.',
          status: 409 as const,
        };
      }

      const upsert = await client.query<{
        id: number;
        request_id: number;
        provider_id: number;
        offered_price_bdt: number;
        eta_minutes: number;
        note: string | null;
        status: string;
        created_at: unknown;
      }>(
        `INSERT INTO public.open_job_offers
           (request_id, provider_id, offered_price_bdt, eta_minutes, note, status, created_at)
         VALUES ($1, $2, $3, $4, $5, 'pending', NOW())
         ON CONFLICT (request_id, provider_id) DO UPDATE SET
           offered_price_bdt = EXCLUDED.offered_price_bdt,
           eta_minutes       = EXCLUDED.eta_minutes,
           note              = EXCLUDED.note,
           status            = 'pending',
           created_at        = NOW()
         RETURNING id, request_id, provider_id, offered_price_bdt, eta_minutes, note, status, created_at`,
        [job.id, prov.id, offeredPriceBdt, etaMinutes, note]
      );

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [
          job.customer_id,
          'New offer on your open job',
          `${user.name} offered ৳${offeredPriceBdt} (~${etaMinutes} min) for ${job.service_name}.`,
          '/customer',
        ]
      );

      const offer = upsert.rows[0];
      return {
        offer: {
          id: offer.id,
          requestId: offer.request_id,
          providerId: offer.provider_id,
          offeredPriceBdt: Number(offer.offered_price_bdt) || offeredPriceBdt,
          etaMinutes: Number(offer.eta_minutes) || etaMinutes,
          note: offer.note ?? '',
          status: 'pending' as const,
          createdAt: toIsoStringSafe(offer.created_at),
        },
      };
    });

    if ('error' in result) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, offer: result.offer });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/open-jobs/[id]/offers error:', err);
    return NextResponse.json({ ok: false, error: 'Could not send offer.' }, { status: 500 });
  }
}
