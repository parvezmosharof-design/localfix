import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';
import type { VerificationStatus } from '@/lib/schema-types';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureCoreExtensions();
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
      nidVerified?: unknown;
      certificateVerified?: unknown;
      tradeTestPassed?: unknown;
      verificationNotes?: unknown;
    } | null;

    const nextStatus =
      typeof body?.verificationStatus === 'string'
        ? (body.verificationStatus as VerificationStatus)
        : null;

    if (nextStatus !== 'verified' && nextStatus !== 'rejected' && nextStatus !== 'pending') {
      return NextResponse.json({ ok: false, error: 'Invalid verification status.' }, { status: 400 });
    }

    const nidVerified = Boolean(body?.nidVerified);
    const certificateVerified = Boolean(body?.certificateVerified);
    const tradeTestPassed = Boolean(body?.tradeTestPassed);

    if (nextStatus === 'verified' && (!nidVerified || !certificateVerified || !tradeTestPassed)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Please complete all 3 verification checks (NID, Certificate/Experience, and Practical Trade Test) before approving.',
        },
        { status: 400 }
      );
    }

    const notesInput =
      typeof body?.verificationNotes === 'string' && body.verificationNotes.trim() !== ''
        ? body.verificationNotes.trim().slice(0, 1000)
        : null;

    const reason =
      typeof body?.rejectionReason === 'string' && body.rejectionReason.trim() !== ''
        ? body.rejectionReason.trim().slice(0, 255)
        : notesInput
          ? notesInput.slice(0, 255)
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
                  nid_verified = TRUE,
                  certificate_verified = TRUE,
                  trade_test_passed = TRUE,
                  verification_notes = COALESCE($1, verification_notes),
                  verified_at = NOW(),
                  verified_by = $2
            WHERE id = $3`,
          [notesInput, user.id, providerId]
        );
      } else if (nextStatus === 'rejected') {
        await client.query(
          `UPDATE public.provider_profiles
              SET verification_status = 'rejected',
                  rejection_reason = $1,
                  nid_verified = $2,
                  certificate_verified = $3,
                  trade_test_passed = $4,
                  verification_notes = COALESCE($5, verification_notes),
                  verified_at = NULL,
                  verified_by = $6
            WHERE id = $7`,
          [
            reason ?? 'Please update your skill proof details and resubmit.',
            nidVerified,
            certificateVerified,
            tradeTestPassed,
            notesInput,
            user.id,
            providerId,
          ]
        );
      } else {
        await client.query(
          `UPDATE public.provider_profiles
              SET verification_status = 'pending',
                  rejection_reason = NULL,
                  nid_verified = $1,
                  certificate_verified = $2,
                  trade_test_passed = $3,
                  verification_notes = COALESCE($4, verification_notes),
                  verified_at = NULL,
                  verified_by = NULL
            WHERE id = $5`,
          [nidVerified, certificateVerified, tradeTestPassed, notesInput, providerId]
        );
      }

      const msgTitle =
        nextStatus === 'verified'
          ? 'Provider profile & skills verified'
          : nextStatus === 'rejected'
            ? 'Verification update required'
            : 'Verification returned to pending';

      const msgBody =
        nextStatus === 'verified'
          ? 'Congratulations! Your NID, certificates, and trade skills are verified — customers can see your verified badge now.'
          : nextStatus === 'rejected'
            ? reason ?? 'Please update your skill proof details and resubmit.'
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

    return NextResponse.json({
      ok: true,
      id: providerId,
      verificationStatus: nextStatus,
      nidVerified,
      certificateVerified,
      tradeTestPassed,
      verificationNotes: notesInput,
    });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/admin/providers/[id] error:', err);
    return NextResponse.json(
      { ok: false, error: 'Failed to update provider verification.' },
      { status: 500 }
    );
  }
}
