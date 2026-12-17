import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { generateStartOtp, normalizePreferredTime } from '@/lib/open-jobs-data';
import { parsePositiveIntId, toDatePart } from '@/lib/validation';

export async function POST(
  _req: Request,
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
          error: 'Your provider profile must be verified before accepting open jobs.',
          status: 403 as const,
        };
      }

      const reqRes = await client.query<{
        id: number;
        customer_id: number;
        service_id: number;
        budget_bdt: number;
        description: string;
        address: string;
        lat: number;
        lng: number;
        preferred_date: unknown;
        preferred_time: unknown;
        allow_instant_accept: boolean;
        status: string;
        service_name: string;
      }>(
        `SELECT r.id,
                r.customer_id,
                r.service_id,
                r.budget_bdt,
                r.description,
                r.address,
                r.lat,
                r.lng,
                r.preferred_date,
                r.preferred_time,
                r.allow_instant_accept,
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
      if (job.customer_id === user.id) {
        return { error: 'You cannot accept your own job request.', status: 400 as const };
      }
      if (job.status !== 'open') {
        return {
          error: 'This open job has already been claimed by another technician or cancelled.',
          status: 409 as const,
        };
      }
      if (!job.allow_instant_accept) {
        return {
          error: 'This customer only accepts offers. Please send a counter-offer instead.',
          status: 400 as const,
        };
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
          prov.id,
          job.service_id,
          bookingDate,
          bookingTime,
          job.address,
          job.lat,
          job.lng,
          job.description,
          job.budget_bdt,
          startOtp,
        ]
      );

      const bookingId = bookingInsert.rows[0].id;

      await client.query(
        `UPDATE public.open_job_requests
            SET status = 'matched',
                matched_booking_id = $1,
                updated_at = NOW()
          WHERE id = $2`,
        [bookingId, job.id]
      );

      await client.query(
        `UPDATE public.open_job_offers
            SET status = 'rejected'
          WHERE request_id = $1
            AND status = 'pending'`,
        [job.id]
      );

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [
          job.customer_id,
          'Open job accepted!',
          `${user.name} accepted your ${job.service_name} request at ৳${job.budget_bdt}. Start PIN: ${startOtp}`,
          `/bookings/${bookingId}`,
        ]
      );

      return { bookingId };
    });

    if ('error' in result) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      ok: true,
      bookingId: result.bookingId,
      status: 'matched',
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/open-jobs/[id]/accept error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not accept open job right now.' },
      { status: 500 }
    );
  }
}
