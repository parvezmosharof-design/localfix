import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { parsePositiveIntId, toIsoStringSafe } from '@/lib/validation';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json(
        { ok: false, error: 'Only customers can rate bookings.' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      rating?: unknown;
      comment?: unknown;
    } | null;

    const rating = Number(body?.rating);
    const comment =
      typeof body?.comment === 'string' && body.comment.trim() !== ''
        ? body.comment.trim().slice(0, 1000)
        : null;

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return NextResponse.json(
        { ok: false, error: 'Please select a star rating between 1 and 5.' },
        { status: 400 }
      );
    }

    const outcome = await withTransaction(async (client) => {
      const checkRes = await client.query<{
        id: number;
        status: string;
        provider_id: number;
        provider_user_id: number;
      }>(
        `SELECT b.id, b.status, b.provider_id, pp.user_id AS provider_user_id
           FROM public.bookings b
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
          WHERE b.id = $1 AND b.customer_id = $2
          LIMIT 1`,
        [bookingId, user.id]
      );

      const booking = checkRes.rows[0];
      if (!booking) return { kind: 'not_found' as const };
      if (booking.status !== 'completed') return { kind: 'not_completed' as const };

      const revRes = await client.query<{
        id: number;
        rating: number;
        comment: string | null;
        created_at: string;
      }>(
        `INSERT INTO public.reviews (booking_id, customer_id, provider_id, rating, comment)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (booking_id) DO UPDATE
           SET rating = EXCLUDED.rating,
               comment = EXCLUDED.comment
         RETURNING id, rating, comment, created_at`,
        [bookingId, user.id, booking.provider_id, rating, comment]
      );

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'review')`,
        [
          booking.provider_user_id,
          `New ${rating}-star review`,
          `${user.name} rated booking #${bookingId} (${rating}/5).`,
          `/bookings/${bookingId}`,
        ]
      );

      return { kind: 'ok' as const, review: revRes.rows[0] };
    });

    if (outcome.kind === 'not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (outcome.kind === 'not_completed') {
      return NextResponse.json(
        { ok: false, error: 'You can submit a review after the job is marked completed.' },
        { status: 409 }
      );
    }

    return NextResponse.json({
      ok: true,
      review: {
        ...outcome.review,
        created_at: toIsoStringSafe(outcome.review.created_at),
      },
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/bookings/[id]/review error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to save review.' }, { status: 500 });
  }
}
