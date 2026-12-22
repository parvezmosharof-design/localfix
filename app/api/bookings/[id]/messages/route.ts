import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { parsePositiveIntId, toIsoStringSafe } from '@/lib/validation';

interface BookingPartyRow {
  id: number;
  customer_id: number;
  provider_user_id: number;
  status: string;
}

interface MessageRow {
  id: number;
  sender_id: number;
  message: string;
  created_at: string;
  sender_name: string;
  sender_role: string;
}

async function authorizeParty(bookingId: number, userId: number, userRole: string) {
  const res = await dbQuery<BookingPartyRow>(
    `SELECT b.id, b.customer_id, pp.user_id AS provider_user_id, b.status
       FROM public.bookings b
       JOIN public.provider_profiles pp ON pp.id = b.provider_id
      WHERE b.id = $1
      LIMIT 1`,
    [bookingId]
  );
  const booking = res.rows[0];
  if (!booking) return { errorStatus: 404 as const };

  const isParty = booking.customer_id === userId || booking.provider_user_id === userId;
  if (!isParty && userRole !== 'admin') {
    return { errorStatus: 403 as const };
  }
  return { booking, isParty };
}

export async function GET(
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

    const auth = await authorizeParty(bookingId, user.id, user.role);
    if ('errorStatus' in auth) {
      return NextResponse.json(
        { ok: false, error: auth.errorStatus === 404 ? 'Not found' : 'Forbidden' },
        { status: auth.errorStatus }
      );
    }

    const { searchParams } = new URL(req.url);
    const afterId = parsePositiveIntId(searchParams.get('after_id')) ?? 0;

    const params: unknown[] = [bookingId];
    let afterSql = '';
    if (afterId > 0) {
      params.push(afterId);
      afterSql = 'AND m.id > $2';
    }

    const msgRes = await dbQuery<MessageRow>(
      `SELECT m.id, m.sender_id, m.message, m.created_at, u.name AS sender_name, u.role AS sender_role
         FROM public.booking_messages m
         JOIN public.users u ON u.id = m.sender_id
        WHERE m.booking_id = $1 ${afterSql}
        ORDER BY m.created_at ASC, m.id ASC
        LIMIT 120`,
      params
    );

    return NextResponse.json({
      ok: true,
      messages: msgRes.rows.map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        senderName: m.sender_name,
        senderRole: m.sender_role,
        message: m.message,
        createdAt: toIsoStringSafe(m.created_at),
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/bookings/[id]/messages error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load messages.' }, { status: 500 });
  }
}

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

    const auth = await authorizeParty(bookingId, user.id, user.role);
    if ('errorStatus' in auth) {
      return NextResponse.json(
        { ok: false, error: auth.errorStatus === 404 ? 'Not found' : 'Forbidden' },
        { status: auth.errorStatus }
      );
    }
    if (!auth.isParty) {
      return NextResponse.json(
        { ok: false, error: 'Only the customer or provider can post messages.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as { message?: unknown } | null;
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (message.length < 1 || message.length > 1000) {
      return NextResponse.json(
        { ok: false, error: 'Message must be between 1 and 1000 characters.' },
        { status: 400 }
      );
    }

    const insertRes = await dbQuery<{
      id: number;
      sender_id: number;
      message: string;
      created_at: string;
    }>(
      `INSERT INTO public.booking_messages (booking_id, sender_id, message)
       VALUES ($1, $2, $3)
       RETURNING id, sender_id, message, created_at`,
      [bookingId, user.id, message]
    );

    const created = insertRes.rows[0];
    const recipientUserId =
      user.id === auth.booking.customer_id
        ? auth.booking.provider_user_id
        : auth.booking.customer_id;

    try {
      await dbQuery(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [
          recipientUserId,
          `New message on booking #${bookingId}`,
          `${user.name}: ${message.slice(0, 120)}`,
          `/bookings/${bookingId}#inbox`,
        ]
      );
    } catch (notifyErr) {
      console.error('[LocalFix v2] chat notify skipped:', notifyErr);
    }

    return NextResponse.json(
      {
        ok: true,
        message: {
          id: created.id,
          senderId: created.sender_id,
          senderName: user.name,
          senderRole: user.role,
          message: created.message,
          createdAt: toIsoStringSafe(created.created_at),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[LocalFix v2] POST /api/bookings/[id]/messages error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to send message.' }, { status: 500 });
  }
}
