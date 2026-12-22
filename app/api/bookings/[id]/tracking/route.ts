import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { DHAKA_CENTER, haversineKm, resolveProviderCoords, toFiniteCoord } from '@/lib/locations';
import { parsePositiveIntId, toNullableIsoString } from '@/lib/validation';
import type { BookingStatus } from '@/lib/schema-types';

interface TrackingBookingRow {
  id: number;
  status: BookingStatus;
  customer_id: number;
  latitude: string | null;
  longitude: string | null;
  customer_profile_lat: string | null;
  customer_profile_lng: string | null;
  provider_id: number;
  provider_user_id: number;
  provider_is_online: boolean;
  provider_current_lat: number | null;
  provider_current_lng: number | null;
  provider_location_updated_at: unknown;
  provider_base_lat: string | null;
  provider_base_lng: string | null;
  provider_area: string | null;
  provider_city: string | null;
  provider_address: string | null;
}

async function fetchTrackingRow(bookingId: number): Promise<TrackingBookingRow | null> {
  const res = await dbQuery<TrackingBookingRow>(
    `SELECT b.id,
            b.status,
            b.customer_id,
            b.latitude,
            b.longitude,
            cp.latitude AS customer_profile_lat,
            cp.longitude AS customer_profile_lng,
            pp.id AS provider_id,
            pp.user_id AS provider_user_id,
            COALESCE(pp.is_online, FALSE) AS provider_is_online,
            pp.current_lat AS provider_current_lat,
            pp.current_lng AS provider_current_lng,
            pp.location_updated_at AS provider_location_updated_at,
            pp.latitude AS provider_base_lat,
            pp.longitude AS provider_base_lng,
            pp.service_area AS provider_area,
            pp.city AS provider_city,
            pp.address AS provider_address
       FROM public.bookings b
       LEFT JOIN public.customer_profiles cp ON cp.user_id = b.customer_id
       JOIN public.provider_profiles pp ON pp.id = b.provider_id
      WHERE b.id = $1
      LIMIT 1`,
    [bookingId]
  );
  return res.rows[0] ?? null;
}

function buildTrackingPayload(row: TrackingBookingRow, overrides?: {
  providerLat?: number;
  providerLng?: number;
  providerIsOnline?: boolean;
  providerUpdatedAt?: unknown;
}) {
  const bookingLat =
    toFiniteCoord(row.latitude, -90, 90) ??
    toFiniteCoord(row.customer_profile_lat, -90, 90) ??
    DHAKA_CENTER.lat;
  const bookingLng =
    toFiniteCoord(row.longitude, -180, 180) ??
    toFiniteCoord(row.customer_profile_lng, -180, 180) ??
    DHAKA_CENTER.lng;

  const fallbackPro = resolveProviderCoords({
    providerId: row.provider_id,
    currentLat: row.provider_current_lat,
    currentLng: row.provider_current_lng,
    baseLat: row.provider_base_lat,
    baseLng: row.provider_base_lng,
    serviceArea: row.provider_area,
    city: row.provider_city,
    address: row.provider_address,
  });

  const providerLat = overrides?.providerLat ?? fallbackPro.lat;
  const providerLng = overrides?.providerLng ?? fallbackPro.lng;
  const distanceKm = haversineKm(bookingLat, bookingLng, providerLat, providerLng);
  const etaMinutes = Math.max(2, Math.round(distanceKm * 4));

  return {
    status: row.status,
    providerIsOnline: overrides?.providerIsOnline ?? Boolean(row.provider_is_online),
    providerLat,
    providerLng,
    providerUpdatedAt: toNullableIsoString(
      overrides && 'providerUpdatedAt' in overrides
        ? overrides.providerUpdatedAt
        : row.provider_location_updated_at
    ),
    bookingLat,
    bookingLng,
    distanceKm,
    etaMinutes,
  };
}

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

    const row = await fetchTrackingRow(bookingId);
    if (!row) {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }

    const allowed =
      row.customer_id === user.id ||
      row.provider_user_id === user.id ||
      user.role === 'admin';
    if (!allowed) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    return NextResponse.json({
      ok: true,
      ...buildTrackingPayload(row),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/bookings/[id]/tracking error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to load live tracking data.' },
      { status: 500 }
    );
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
    if (user.role !== 'provider') {
      return NextResponse.json(
        { ok: false, error: 'Only assigned providers can update live tracking.' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const bookingId = parsePositiveIntId(rawId);
    if (!bookingId) {
      return NextResponse.json({ ok: false, error: 'Invalid booking ID.' }, { status: 400 });
    }

    const row = await fetchTrackingRow(bookingId);
    if (!row) {
      return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 });
    }
    if (row.provider_user_id !== user.id) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }
    if (row.status !== 'confirmed' && row.status !== 'in_progress') {
      return NextResponse.json(
        { ok: false, error: 'Live tracking is only available on active bookings.' },
        { status: 409 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      lat?: unknown;
      lng?: unknown;
      latitude?: unknown;
      longitude?: unknown;
      mode?: unknown;
    } | null;

    const currentSnapshot = buildTrackingPayload(row);
    let nextLat: number;
    let nextLng: number;

    if (body?.mode === 'simulate_approach') {
      // Demo helper: move technician coordinates 30% closer to customer's booking pin.
      nextLat = Number(
        (
          currentSnapshot.providerLat +
          (currentSnapshot.bookingLat - currentSnapshot.providerLat) * 0.3
        ).toFixed(6)
      );
      nextLng = Number(
        (
          currentSnapshot.providerLng +
          (currentSnapshot.bookingLng - currentSnapshot.providerLng) * 0.3
        ).toFixed(6)
      );
    } else {
      const parsedLat = toFiniteCoord(body?.lat ?? body?.latitude, -90, 90);
      const parsedLng = toFiniteCoord(body?.lng ?? body?.longitude, -180, 180);
      if (parsedLat === null || parsedLng === null) {
        return NextResponse.json(
          { ok: false, error: 'Valid latitude and longitude coordinates are required.' },
          { status: 400 }
        );
      }
      nextLat = Number(parsedLat.toFixed(6));
      nextLng = Number(parsedLng.toFixed(6));
    }

    const updRes = await dbQuery<{ location_updated_at: unknown }>(
      `UPDATE public.provider_profiles
          SET current_lat = $1,
              current_lng = $2,
              is_online = TRUE,
              location_updated_at = NOW()
        WHERE id = $3
        RETURNING location_updated_at`,
      [nextLat, nextLng, row.provider_id]
    );

    return NextResponse.json({
      ok: true,
      ...buildTrackingPayload(row, {
        providerLat: nextLat,
        providerLng: nextLng,
        providerIsOnline: true,
        providerUpdatedAt: updRes.rows[0]?.location_updated_at ?? null,
      }),
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/bookings/[id]/tracking error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update live GPS location.' },
      { status: 500 }
    );
  }
}
