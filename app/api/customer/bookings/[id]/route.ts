import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as
      | { action?: unknown; cancelReason?: unknown }
      | null;

    if (body?.action !== 'cancel') {
      return NextResponse.json({ ok: false, error: 'Unsupported action.' }, { status: 400 });
    }

    const cancelReason =
      typeof body.cancelReason === 'string' && body.cancelReason.trim() !== ''
        ? body.cancelReason.trim().slice(0, 255)
        : 'Cancelled by customer';

    const outcome = await withTransaction(async (client) => {
      const checkRes = await client.query<{
        id: number;
        status: string;
        provider_user_id: number;
        service_name: string;
      }>(
        `SELECT b.id, b.status, pp.user_id AS provider_user_id, s.name AS service_name
           FROM public.bookings b
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
           JOIN public.services s ON s.id = b.service_id
          WHERE b.id = $1 AND b.customer_id = $2
          FOR UPDATE`,
        [bookingId, user.id]
      );

      const booking = checkRes.rows[0];
      if (!booking) {
        return { kind: 'not_found' as const };
      }

      if (booking.status !== 'pending' && booking.status !== 'confirmed') {
        return { kind: 'not_cancellable' as const };
      }

      await client.query(
        `UPDATE public.bookings
            SET status = 'cancelled',
                cancel_reason = $1,
                cancelled_at = NOW()
          WHERE id = $2`,
        [cancelReason, bookingId]
      );

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [
          booking.provider_user_id,
          'Booking cancelled',
          `${user.name} cancelled booking #${bookingId} (${booking.service_name}).`,
          '/provider',
        ]
      );

      return { kind: 'cancelled' as const };
    });

    if (outcome.kind === 'not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (outcome.kind === 'not_cancellable') {
      return NextResponse.json(
        { ok: false, error: 'Only pending or confirmed bookings can be cancelled.' },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, id: bookingId, status: 'cancelled' });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/customer/bookings/[id] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not cancel this booking right now.' },
      { status: 500 }
    );
  }
}
