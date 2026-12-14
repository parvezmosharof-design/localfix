import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';
import type { BookingStatus } from '@/lib/schema-types';

const ALLOWED_STATUSES = new Set<BookingStatus>([
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled',
  'rejected',
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      status?: unknown;
      note?: unknown;
    } | null;

    const nextStatus = typeof body?.status === 'string' ? (body.status as BookingStatus) : null;
    if (!nextStatus || !ALLOWED_STATUSES.has(nextStatus)) {
      return NextResponse.json({ ok: false, error: 'Invalid booking status.' }, { status: 400 });
    }

    const note =
      typeof body?.note === 'string' && body.note.trim() !== ''
        ? body.note.trim().slice(0, 255)
        : null;

    const outcome = await withTransaction(async (client) => {
      const checkRes = await client.query<{
        id: number;
        customer_id: number;
        provider_user_id: number;
      }>(
        `SELECT b.id, b.customer_id, pp.user_id AS provider_user_id
           FROM public.bookings b
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
          WHERE b.id = $1
          FOR UPDATE`,
        [bookingId]
      );

      const booking = checkRes.rows[0];
      if (!booking) return { notFound: true as const };

      if (nextStatus === 'confirmed') {
        await client.query(
          `UPDATE public.bookings
              SET status = 'confirmed',
                  accepted_at = COALESCE(accepted_at, NOW()),
                  provider_note = COALESCE($1, provider_note)
            WHERE id = $2`,
          [note, bookingId]
        );
      } else if (nextStatus === 'in_progress') {
        await client.query(
          `UPDATE public.bookings
              SET status = 'in_progress',
                  started_at = COALESCE(started_at, NOW()),
                  provider_note = COALESCE($1, provider_note)
            WHERE id = $2`,
          [note, bookingId]
        );
      } else if (nextStatus === 'completed') {
        await client.query(
          `UPDATE public.bookings
              SET status = 'completed',
                  completed_at = COALESCE(completed_at, NOW()),
                  provider_note = COALESCE($1, provider_note)
            WHERE id = $2`,
          [note, bookingId]
        );
      } else if (nextStatus === 'cancelled' || nextStatus === 'rejected') {
        await client.query(
          `UPDATE public.bookings
              SET status = $1,
                  cancelled_at = COALESCE(cancelled_at, NOW()),
                  cancel_reason = COALESCE($2, cancel_reason)
            WHERE id = $3`,
          [nextStatus, note ?? `Updated to ${nextStatus} by admin`, bookingId]
        );
      } else {
        await client.query(
          `UPDATE public.bookings
              SET status = 'pending',
                  provider_note = COALESCE($1, provider_note)
            WHERE id = $2`,
          [note, bookingId]
        );
      }

      const notifMsg = `Admin updated booking #${bookingId} status to ${nextStatus}.`;
      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking'),
                ($5, $2, $3, $4, 'booking')`,
        [
          booking.customer_id,
          'Booking status updated',
          notifMsg,
          `/bookings/${bookingId}`,
          booking.provider_user_id,
        ]
      );

      return { notFound: false as const };
    });

    if (outcome.notFound) {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: bookingId, status: nextStatus });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/admin/bookings/[id] error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to update booking.' }, { status: 500 });
  }
}
