import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';
import type { VerificationStatus } from '@/lib/schema-types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const { id: rawId } = await context.params;
    const providerId = parsePositiveIntId(rawId);
    if (!providerId) {
      return NextResponse.json({ ok: false, error: 'Invalid provider ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      verificationStatus?: unknown;
      rejectionReason?: unknown;
    } | null;

    const nextStatus =
      typeof body?.verificationStatus === 'string'
        ? (body.verificationStatus as VerificationStatus)
        : null;

    if (nextStatus !== 'verified' && nextStatus !== 'rejected' && nextStatus !== 'pending') {
      return NextResponse.json({ ok: false, error: 'Invalid verification status.' }, { status: 400 });
    }

    const reason =
      typeof body?.rejectionReason === 'string' && body.rejectionReason.trim() !== ''
        ? body.rejectionReason.trim().slice(0, 255)
        : null;

    const outcome = await withTransaction(async (client) => {
      const checkRes = await client.query<{ id: number; user_id: number; name: string }>(
        `SELECT pp.id, pp.user_id, u.name
           FROM public.provider_profiles pp
           JOIN public.users u ON u.id = pp.user_id
          WHERE pp.id = $1
          FOR UPDATE`,
        [providerId]
      );
      const target = checkRes.rows[0];
      if (!target) return { notFound: true as const };

      if (nextStatus === 'verified') {
        await client.query(
          `UPDATE public.provider_profiles
              SET verification_status = 'verified',
                  rejection_reason = NULL,
                  verified_at = NOW(),
                  verified_by = $1
            WHERE id = $2`,
          [user.id, providerId]
        );
      } else if (nextStatus === 'rejected') {
        await client.query(
          `UPDATE public.provider_profiles
              SET verification_status = 'rejected',
                  rejection_reason = $1,
                  verified_at = NULL,
                  verified_by = $2
            WHERE id = $3`,
          [reason ?? 'Please update your profile details and resubmit.', user.id, providerId]
        );
      } else {
        await client.query(
          `UPDATE public.provider_profiles
              SET verification_status = 'pending',
                  rejection_reason = NULL,
                  verified_at = NULL,
                  verified_by = NULL
            WHERE id = $1`,
          [providerId]
        );
      }

      const msgTitle =
        nextStatus === 'verified'
          ? 'Provider profile verified'
          : nextStatus === 'rejected'
            ? 'Verification update required'
            : 'Verification returned to pending';

      const msgBody =
        nextStatus === 'verified'
          ? 'Congratulations! Your profile is verified and customers can book you now.'
          : nextStatus === 'rejected'
            ? reason ?? 'Please update your profile details and resubmit.'
            : 'Your verification status has been moved back to pending review.';

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, '/provider', 'provider')`,
        [target.user_id, msgTitle, msgBody]
      );

      return { notFound: false as const };
    });

    if (outcome.notFound) {
      return NextResponse.json({ ok: false, error: 'Provider not found.' }, { status: 404 });
    }

    return NextResponse.json({ ok: true, id: providerId, verificationStatus: nextStatus });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/admin/providers/[id] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to update provider verification.' },
      { status: 500 }
    );
  }
}
