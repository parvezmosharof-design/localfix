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

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      subject?: unknown;
      message?: unknown;
    } | null;

    const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body?.message === 'string' ? body.message.trim() : '';

    if (subject.length < 3 || subject.length > 200) {
      return NextResponse.json(
        { ok: false, error: 'Subject must be between 3 and 200 characters.' },
        { status: 400 }
      );
    }
    if (message.length < 5 || message.length > 2000) {
      return NextResponse.json(
        { ok: false, error: 'Please explain the issue (at least 5 characters).' },
        { status: 400 }
      );
    }

    const result = await withTransaction(async (client) => {
      const checkRes = await client.query<{
        id: number;
        customer_id: number;
        provider_user_id: number;
      }>(
        `SELECT b.id, b.customer_id, pp.user_id AS provider_user_id
           FROM public.bookings b
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
          WHERE b.id = $1
          LIMIT 1`,
        [bookingId]
      );

      const booking = checkRes.rows[0];
      if (!booking) return { kind: 'not_found' as const };
      if (booking.customer_id !== user.id && booking.provider_user_id !== user.id) {
        return { kind: 'forbidden' as const };
      }

      const insertRes = await client.query<{
        id: number;
        subject: string;
        message: string;
        status: string;
        created_at: string;
      }>(
        `INSERT INTO public.complaints (user_id, booking_id, subject, message, status)
         VALUES ($1, $2, $3, $4, 'open')
         RETURNING id, subject, message, status, created_at`,
        [user.id, bookingId, subject, message]
      );

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         SELECT id, $1, $2, $3, 'complaint'
           FROM public.users
          WHERE role = 'admin' AND status = 'active'`,
        [
          `New complaint on booking #${bookingId}`,
          `${user.name}: ${subject}`,
          `/bookings/${bookingId}`,
        ]
      );

      return { kind: 'ok' as const, complaint: insertRes.rows[0] };
    });

    if (result.kind === 'not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (result.kind === 'forbidden') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json(
      {
        ok: true,
        complaint: {
          ...result.complaint,
          created_at: toIsoStringSafe(result.complaint.created_at),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[LocalFix v2] POST /api/bookings/[id]/complaint error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to submit complaint.' }, { status: 500 });
  }
}
