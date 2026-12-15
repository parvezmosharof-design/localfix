import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { parsePositiveIntId, toIsoStringSafe } from '@/lib/validation';
import type { BookingStatus, PaymentStatus } from '@/lib/schema-types';

type DemoPayMethod = 'cash' | 'bkash' | 'nagad';

const METHOD_PREFIX: Record<DemoPayMethod, string> = {
  cash: 'LF-CASH',
  bkash: 'LF-BK',
  nagad: 'LF-NG',
};

const METHOD_DISPLAY: Record<DemoPayMethod, string> = {
  cash: 'Cash',
  bkash: 'bKash',
  nagad: 'Nagad',
};

const BD_MOBILE_RE = /^01[3-9]\d{8}$/;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureCoreExtensions();
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json(
        { ok: false, error: 'Only customers can complete booking payment.' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      method?: unknown;
      walletNumber?: unknown;
    } | null;

    const rawMethod = typeof body?.method === 'string' ? body.method.trim().toLowerCase() : '';
    if (rawMethod !== 'cash' && rawMethod !== 'bkash' && rawMethod !== 'nagad') {
      return NextResponse.json(
        { ok: false, error: 'Please select Cash, bKash, or Nagad.' },
        { status: 400 }
      );
    }
    const method: DemoPayMethod = rawMethod;

    const rawWallet =
      typeof body?.walletNumber === 'string' ? body.walletNumber.replace(/[\s\-()]/g, '').trim() : '';
    if ((method === 'bkash' || method === 'nagad') && rawWallet !== '' && !BD_MOBILE_RE.test(rawWallet)) {
      return NextResponse.json(
        { ok: false, error: 'Enter a valid 11-digit mobile number (e.g. 017XXXXXXXX).' },
        { status: 400 }
      );
    }

    const result = await withTransaction(async (client) => {
      const lockRes = await client.query<{
        id: number;
        customer_id: number;
        provider_user_id: number;
        service_name: string;
        estimated_price: string;
        status: BookingStatus;
        payment_status: PaymentStatus;
      }>(
        `SELECT b.id,
                b.customer_id,
                pp.user_id AS provider_user_id,
                s.name AS service_name,
                b.estimated_price,
                b.status,
                b.payment_status
           FROM public.bookings b
           JOIN public.provider_profiles pp ON pp.id = b.provider_id
           JOIN public.services s ON s.id = b.service_id
          WHERE b.id = $1
          FOR UPDATE`,
        [bookingId]
      );

      const booking = lockRes.rows[0];
      if (!booking) {
        return { kind: 'not_found' as const };
      }
      if (booking.customer_id !== user.id) {
        return { kind: 'forbidden' as const };
      }
      if (booking.status !== 'completed') {
        return { kind: 'not_completed' as const };
      }
      if (booking.payment_status === 'paid') {
        return { kind: 'already_paid' as const };
      }

      const existingPaid = await client.query<{ id: number }>(
        `SELECT id FROM public.payments WHERE booking_id = $1 AND status = 'paid' LIMIT 1`,
        [bookingId]
      );
      if (existingPaid.rows[0]) {
        await client.query(`UPDATE public.bookings SET payment_status = 'paid' WHERE id = $1`, [
          bookingId,
        ]);
        return { kind: 'already_paid' as const };
      }

      const amount = Math.max(0, Number(booking.estimated_price) || 0);
      const token = crypto.randomBytes(3).toString('hex').toUpperCase();
      const invoiceNo = `LF-${bookingId}-${token.slice(0, 4)}`;
      const transactionRef = `${METHOD_PREFIX[method]}-${bookingId}-${token}`;

      const payInsert = await client.query<{
        invoice_no: string;
        method: string;
        amount: string;
        transaction_ref: string;
        status: string;
        created_at: string;
      }>(
        `INSERT INTO public.payments
           (booking_id, invoice_no, method, amount, status, transaction_ref)
         VALUES ($1, $2, $3, $4, 'paid', $5)
         RETURNING invoice_no, method, amount, transaction_ref, status, created_at`,
        [bookingId, invoiceNo, method, amount, transactionRef]
      );

      await client.query(`UPDATE public.bookings SET payment_status = 'paid' WHERE id = $1`, [
        bookingId,
      ]);

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'payment')`,
        [
          booking.provider_user_id,
          'Payment received',
          `${user.name} paid ৳${Math.round(amount)} via ${METHOD_DISPLAY[method]} for booking #${bookingId} (${booking.service_name}). Ref: ${transactionRef}`,
          `/bookings/${bookingId}`,
        ]
      );

      const saved = payInsert.rows[0];
      return {
        kind: 'ok' as const,
        payment: {
          invoiceNo: saved.invoice_no,
          method: saved.method,
          amount: Number(saved.amount) || amount,
          transactionRef: saved.transaction_ref,
          status: saved.status,
          createdAt: toIsoStringSafe(saved.created_at),
        },
      };
    });

    if (result.kind === 'not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (result.kind === 'forbidden') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }
    if (result.kind === 'not_completed') {
      return NextResponse.json(
        { ok: false, error: 'Payment is available after the job is marked completed.' },
        { status: 400 }
      );
    }
    if (result.kind === 'already_paid') {
      return NextResponse.json(
        { ok: false, error: 'This booking is already paid.' },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, payment: result.payment }, { status: 201 });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/bookings/[id]/pay error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not complete demo payment right now.' },
      { status: 500 }
    );
  }
}
