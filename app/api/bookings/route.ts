import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { toFiniteCoord } from '@/lib/locations';
import {
  isValidIsoCalendarDate,
  parsePositiveIntId,
  validateOptionalImageDataUrl,
} from '@/lib/validation';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export async function POST(req: NextRequest) {
  try {
    await ensureCoreExtensions();
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Please sign in to book a service.' }, { status: 401 });
    }
    if (user.role !== 'customer') {
      return NextResponse.json(
        { ok: false, error: 'Only customer accounts can submit service bookings.' },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ ok: false, error: 'Invalid booking payload.' }, { status: 400 });
    }

    const providerId = parsePositiveIntId(body.providerId);
    const serviceId = parsePositiveIntId(body.serviceId);
    const bookingDateRaw = typeof body.bookingDate === 'string' ? body.bookingDate.trim() : '';
    const bookingTimeRaw = typeof body.bookingTime === 'string' ? body.bookingTime.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const problemDescription =
      typeof body.problemDescription === 'string' ? body.problemDescription.trim() : '';
    const isUrgent = Boolean(body.isUrgent);

    const photoCheck = validateOptionalImageDataUrl(body.problemPhotoUrl, 160_000, 'Problem photo');
    if (!photoCheck.ok) {
      return NextResponse.json({ ok: false, error: photoCheck.error }, { status: 400 });
    }
    const problemPhotoUrl = photoCheck.value;

    const lat = toFiniteCoord(body.latitude, -90, 90);
    const lng = toFiniteCoord(body.longitude, -180, 180);

    // Zero timing barriers: allow ANY valid calendar date & time without slot conflicts or lead-time limits.
    if (bookingDateRaw !== '' && !isValidIsoCalendarDate(bookingDateRaw)) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a valid booking date.' },
        { status: 400 }
      );
    }
    if (bookingTimeRaw !== '' && !TIME_RE.test(bookingTimeRaw)) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a valid booking time.' },
        { status: 400 }
      );
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const bookingDate = bookingDateRaw !== '' ? bookingDateRaw : todayIso;
    const bookingTime =
      bookingTimeRaw !== ''
        ? bookingTimeRaw.length === 5
          ? `${bookingTimeRaw}:00`
          : bookingTimeRaw
        : '11:00:00';

    if (!providerId || !serviceId) {
      return NextResponse.json(
        { ok: false, error: 'Please choose a valid provider and service.' },
        { status: 400 }
      );
    }

    if (address.length < 4 || address.length > 500) {
      return NextResponse.json(
        { ok: false, error: 'Please enter a service address (4 to 500 characters).' },
        { status: 400 }
      );
    }

    if (problemDescription.length > 1000) {
      return NextResponse.json(
        { ok: false, error: 'Notes must be 1000 characters or fewer.' },
        { status: 400 }
      );
    }

    const result = await withTransaction(async (client) => {
      const offerRes = await client.query<{
        price: string;
        service_name: string;
        provider_user_id: number;
        provider_name: string;
      }>(
        `SELECT ps.price,
                s.name AS service_name,
                pp.user_id AS provider_user_id,
                u.name AS provider_name
           FROM public.provider_profiles pp
           JOIN public.users u ON u.id = pp.user_id
           JOIN public.provider_services ps ON ps.provider_id = pp.id
           JOIN public.services s ON s.id = ps.service_id
          WHERE pp.id = $1
            AND ps.service_id = $2
            AND pp.verification_status = 'verified'
            AND u.status = 'active'
            AND u.role = 'provider'
            AND s.status = 'active'
          LIMIT 1`,
        [providerId, serviceId]
      );

      const offer = offerRes.rows[0];
      if (!offer) {
        return { notFound: true as const };
      }

      const bookingInsert = await client.query<{ id: number; status: string; created_at: string }>(
        `INSERT INTO public.bookings
           (customer_id, provider_id, service_id, booking_date, booking_time,
            address, latitude, longitude, problem_description, problem_photo_url, is_urgent,
            estimated_price, status, payment_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending', 'unpaid')
         RETURNING id, status, created_at`,
        [
          user.id,
          providerId,
          serviceId,
          bookingDate,
          bookingTime,
          address,
          lat,
          lng,
          problemDescription !== '' ? problemDescription : null,
          problemPhotoUrl,
          isUrgent,
          offer.price,
        ]
      );

      const created = bookingInsert.rows[0];

      if (phone !== '' && /^[0-9+\-\s]{6,20}$/.test(phone)) {
        await client.query('UPDATE public.users SET phone = $1 WHERE id = $2', [phone, user.id]);
      }

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'booking')`,
        [
          offer.provider_user_id,
          isUrgent ? 'Urgent booking request' : 'New booking request',
          `${user.name} requested ${offer.service_name} for ${bookingDate} at ${bookingTime.slice(0, 5)}.`,
          '/provider',
        ]
      );

      return {
        notFound: false as const,
        bookingId: created.id,
        status: created.status,
        serviceName: offer.service_name,
        providerName: offer.provider_name,
        estimatedPrice: Number(offer.price) || 0,
      };
    });

    if (result.notFound) {
      return NextResponse.json(
        { ok: false, error: 'This provider no longer offers the selected service.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        bookingId: result.bookingId,
        status: result.status,
        serviceName: result.serviceName,
        providerName: result.providerName,
        estimatedPrice: result.estimatedPrice,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error('[LocalFix v2] POST /api/bookings error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not save your booking right now. Please try again.' },
      { status: 500 }
    );
  }
}
