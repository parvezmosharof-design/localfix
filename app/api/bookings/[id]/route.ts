import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { fetchBookingDetail } from '@/lib/booking-detail-data';
import { parsePositiveIntId } from '@/lib/validation';

export async function GET(
  _req: NextRequest,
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

    const res = await fetchBookingDetail(bookingId, user);
    if (res.kind === 'not_found') {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (res.kind === 'forbidden') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({
      ok: true,
      viewerRole: user.role,
      booking: res.booking,
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/bookings/[id] error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load booking details.' }, { status: 500 });
  }
}
