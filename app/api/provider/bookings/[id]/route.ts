import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';
import { parsePositiveIntId } from '@/lib/validation';
import type { BookingStatus } from '@/lib/schema-types';

type ProviderAction = 'accept' | 'decline' | 'start' | 'complete' | 'cancel';

const ACTION_CONFIG: Record<
  ProviderAction,
  {
    allowedFrom: BookingStatus[];
    nextStatus: BookingStatus;
    notifyTitle: string;
    notifyVerb: string;
  }
> = {
  accept: {
    allowedFrom: ['pending'],
    nextStatus: 'confirmed',
    notifyTitle: 'Provider accepted your booking',
    notifyVerb: 'accepted',
  },
  decline: {
    allowedFrom: ['pending'],
    nextStatus: 'rejected',
    notifyTitle: 'Booking request declined',
    notifyVerb: 'declined',
  },
  start: {
    allowedFrom: ['confirmed'],
    nextStatus: 'in_progress',
    notifyTitle: 'Technician is on the way',
    notifyVerb: 'started heading to',
  },
  complete: {
    allowedFrom: ['in_progress'],
    nextStatus: 'completed',
    notifyTitle: 'Job marked completed',
    notifyVerb: 'completed',
  },
  cancel: {
    allowedFrom: ['pending', 'confirmed'],
    nextStatus: 'cancelled',
    notifyTitle: 'Booking cancelled by provider',
    notifyVerb: 'cancelled',
  },
};

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'provider') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      note?: unknown;
      otp?: unknown;
    } | null;

    const action = typeof body?.action === 'string' ? (body.action as ProviderAction) : null;
    if (!action || !Object.hasOwn(ACTION_CONFIG, action)) {
      return NextResponse.json({ ok: false, error: 'Invalid booking action.' }, { status: 400 });
    }

    const note =
      typeof body?.note === 'string' && body.note.trim() !== ''
        ? body.note.trim().slice(0, 255)
        : null;
    const submittedOtp =
      typeof body?.otp === 'string'
        ? body.otp.trim()
        : typeof body?.otp === 'number'
          ? String(body.otp).trim()
          : '';

    const profile = await getOrCreateProviderProfile(user.id);
    const rule = ACTION_CONFIG[action];

    const result = await withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        status: BookingStatus;
        customer_id: number;
        service_name: string;
        start_otp: string | null;
      }>(
        `SELECT b.id, b.status, b.customer_id, s.name AS service_name, b.start_otp
           FROM public.bookings b
           JOIN public.services s ON s.id = b.service_id
          WHERE b.id = $1 AND b.provider_id = $2
          FOR UPDATE`,
        [bookingId, profile.id]
      );

      const booking = lockRes.rows[0];
      if (!booking) {
        return { kind: 'not_found' as const };
      }

      if (!rule.allowedFrom.includes(booking.status)) {
        return { kind: 'invalid_transition' as const, currentStatus: booking.status };
      }

      let notifyMessage = `${user.name} ${rule.notifyVerb} booking #${bookingId} (${booking.service_name}).`;

      if (rule.nextStatus === 'confirmed') {
        const startOtp = crypto.randomInt(1000, 10000).toString();
        await client.query(
          `UPDATE public.bookings
              SET status = 'confirmed',
                  accepted_at = COALESCE(accepted_at, NOW()),
                  start_otp = $1,
                  provider_note = COALESCE($2, provider_note)
            WHERE id = $3`,
          [startOtp, note, bookingId]
        );
        notifyMessage = `${user.name} accepted booking #${bookingId} (${booking.service_name}). Job Start PIN: ${startOtp}`;
      } else if (rule.nextStatus === 'in_progress') {
        const expectedOtp = (booking.start_otp ?? '').trim();
        if (expectedOtp !== '' && submittedOtp !== expectedOtp) {
          return { kind: 'invalid_otp' as const };
        }
        await client.query(
          `UPDATE public.bookings
              SET status = 'in_progress',
                  started_at = COALESCE(started_at, NOW()),
                  otp_verified_at = COALESCE(otp_verified_at, NOW()),
                  provider_note = COALESCE($1, provider_note)
            WHERE id = $2`,
          [note, bookingId]
        );
        notifyMessage = `${user.name} verified your Start PIN and started booking #${bookingId} (${booking.service_name}).`;
      } else if (rule.nextStatus === 'completed') {
        await client.query(
          `UPDATE public.bookings
              SET status = 'completed',
                  completed_at = COALESCE(completed_at, NOW()),
                  provider_note = COALESCE($1, provider_note)
            WHERE id = $2`,
          [note, bookingId]
        );
      } else {
        await client.query(
          `UPDATE public.bookings
              SET status = $1,
                  cancelled_at = COALESCE(cancelled_at, NOW()),
                  cancel_reason = COALESCE($2, cancel_reason)
            WHERE id = $3`,
          [rule.nextStatus, note ?? `Marked ${rule.nextStatus} by provider`, bookingId]
        );
      }

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [booking.customer_id, rule.notifyTitle, notifyMessage, `/bookings/${bookingId}`]
      );

      return { kind: 'ok' as const, status: rule.nextStatus };
    });

    if (result.kind === 'not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (result.kind === 'invalid_otp') {
      return NextResponse.json(
        { ok: false, error: 'Invalid 4-digit Start PIN' },
        { status: 400 }
      );
    }
    if (result.kind === 'invalid_transition') {
      return NextResponse.json(
        {
          ok: false,
          error: `Cannot perform '${action}' from status '${result.currentStatus}'.`,
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, id: bookingId, status: result.status });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/provider/bookings/[id] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update booking status.' },
      { status: 500 }
    );
  }
}
