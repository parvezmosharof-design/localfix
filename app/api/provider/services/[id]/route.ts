import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { getOrCreateProviderProfile } from '@/lib/provider-helpers';
import { parsePositiveIntId } from '@/lib/validation';

export async function DELETE(
  _req: NextRequest,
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
    const serviceId = parsePositiveIntId(rawId);
    if (!serviceId) {
      return NextResponse.json({ ok: false, error: 'Invalid service ID.' }, { status: 400 });
    }

    const profile = await getOrCreateProviderProfile(user.id);

    const activeCheck = await dbQuery<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt
         FROM public.bookings
        WHERE provider_id = $1
          AND service_id = $2
          AND status IN ('pending','confirmed','in_progress')`,
      [profile.id, serviceId]
    );

    if (Number(activeCheck.rows[0]?.cnt ?? 0) > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'Cannot remove this service while active bookings depend on it.',
        },
        { status: 409 }
      );
    }

    await dbQuery(
      'DELETE FROM public.provider_services WHERE provider_id = $1 AND service_id = $2',
      [profile.id, serviceId]
    );

    return NextResponse.json({ ok: true, serviceId });
  } catch (err) {
    console.error('[LocalFix v2] DELETE /api/provider/services/[id] error:', err);
    return NextResponse.json({ ok: false, error: 'Could not remove service.' }, { status: 500 });
  }
}
