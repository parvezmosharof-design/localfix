import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { generateStartOtp, normalizePreferredTime } from '@/lib/open-jobs-data';
import { parsePositiveIntId, toDatePart } from '@/lib/validation';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string; offerId: string }> }
) {
  try {
    const user = await getVerifiedActiveUser(['customer']);
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Customer authentication required.' }, { status: 401 });
    }

    const { id, offerId } = await context.params;
    const requestId = parsePositiveIntId(id);
    const parsedOfferId = parsePositiveIntId(offerId);
    if (!requestId || !parsedOfferId) {
      return NextResponse.json({ ok: false, error: 'Invalid request or offer ID.' }, { status: 400 });
    }

    await ensureCoreExtensions();

    const result = await withTransaction(async (client) => {
      const reqRes = await client.query<{
        id: number;
        customer_id: number;
        service_id: number;
        description: string;
        address: string;
        lat: number;
        lng: number;
        preferred_date: unknown;
        preferred_time: unknown;
        status: string;
        service_name: string;
      }>(
        `SELECT r.id,
                r.customer_id,
                r.service_id,
                r.description,
                r.address,
                r.lat,
                r.lng,
                r.preferred_date,
                r.preferred_time,
                r.status,
                s.name AS service_name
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
      if (job.customer_id !== user.id) {
        return { error: 'You do not own this open job request.', status: 403 as const };
      }
      if (job.status !== 'open') {
        return {
          error: 'This open job request is already matched or cancelled.',
          status: 409 as const,
        };
      }

      const offerRes = await client.query<{
        id: number;
        provider_id: number;
        offered_price_bdt: number;
        status: string;
        provider_user_id: number;
        verification_status: string;
        provider_name: string;
      }>(
        `SELECT o.id,
                o.provider_id,
                o.offered_price_bdt,
                o.status,
                pp.user_id AS provider_user_id,
                pp.verification_status,
                pu.name AS provider_name
           FROM public.open_job_offers o
           JOIN public.provider_profiles pp ON pp.id = o.provider_id
           JOIN public.users pu ON pu.id = pp.user_id
          WHERE o.id = $1
            AND o.request_id = $2
            FOR UPDATE OF o`,
        [parsedOfferId, requestId]
      );

      const offer = offerRes.rows[0];
      if (!offer) {
        return { error: 'Offer not found.', status: 404 as const };
      }
      if (offer.status !== 'pending') {
        return { error: 'This offer is no longer available.', status: 409 as const };
      }
      if (offer.verification_status !== 'verified') {
        return { error: 'Selected provider is no longer verified.', status: 400 as const };
      }

      const bookingDate = toDatePart(job.preferred_date) || new Date().toISOString().slice(0, 10);
      const bookingTime = normalizePreferredTime(job.preferred_time) ?? '11:00';
      const startOtp = generateStartOtp();

      const bookingInsert = await client.query<{ id: number }>(
        `INSERT INTO public.bookings
           (customer_id, provider_id, service_id, booking_date, booking_time,
            address, latitude, longitude, problem_description,
            estimated_price, status, payment_status, start_otp, accepted_at)
         VALUES ($1, $2, $3, $4::date, $5::time, $6, $7, $8, $9, $10, 'confirmed', 'unpaid', $11, NOW())
         RETURNING id`,
        [
          job.customer_id,
          offer.provider_id,
          job.service_id,
          bookingDate,
          bookingTime,
          job.address,
          job.lat,
          job.lng,
          job.description,
          offer.offered_price_bdt,
          startOtp,
        ]
      );

      const bookingId = bookingInsert.rows[0].id;

      await client.query(
        `UPDATE public.open_job_offers
            SET status = 'accepted'
          WHERE id = $1`,
        [offer.id]
      );

      await client.query(
        `UPDATE public.open_job_offers
            SET status = 'rejected'
          WHERE request_id = $1
            AND id <> $2
            AND status = 'pending'`,
        [job.id, offer.id]
      );

      await client.query(
        `UPDATE public.open_job_requests
            SET status = 'matched',
                matched_booking_id = $1,
                updated_at = NOW()
          WHERE id = $2`,
        [bookingId, job.id]
      );

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [
          offer.provider_user_id,
          'Offer accepted!',
          `${user.name} accepted your ৳${offer.offered_price_bdt} offer for ${job.service_name}.`,
          `/bookings/${bookingId}`,
        ]
      );

      return { bookingId, startOtp };
    });

    if ('error' in result) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ok: true,
      bookingId: result.bookingId,
      startOtp: result.startOtp,
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/open-jobs/[id]/offers/[offerId]/accept error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not accept offer right now.' },
      { status: 500 }
    );
  }
}
