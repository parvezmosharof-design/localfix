import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { toFiniteCoord } from '@/lib/locations';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';

export async function POST(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'provider') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as {
      isOnline?: unknown;
      latitude?: unknown;
      longitude?: unknown;
    } | null;

    const isOnline = Boolean(body?.isOnline);
    const lat = toFiniteCoord(body?.latitude, -90, 90);
    const lng = toFiniteCoord(body?.longitude, -180, 180);

    const profile = await getOrCreateProviderProfile(user.id);

    if (lat !== null && lng !== null) {
      await dbQuery(
        `UPDATE public.provider_profiles
            SET is_online = $1,
                current_lat = $2,
                current_lng = $3,
                location_updated_at = NOW()
          WHERE id = $4`,
        [isOnline, lat, lng, profile.id]
      );
    } else {
      await dbQuery(
        `UPDATE public.provider_profiles
            SET is_online = $1,
                location_updated_at = CASE WHEN $1 THEN NOW() ELSE location_updated_at END
          WHERE id = $2`,
        [isOnline, profile.id]
      );
    }

    return NextResponse.json({
      ok: true,
      isOnline,
      currentLat: lat ?? profile.current_lat,
      currentLng: lng ?? profile.current_lng,
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/provider/live-status error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update online status.' },
      { status: 500 }
    );
  }
}
