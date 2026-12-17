import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { ensureCoreExtensions, withTransaction } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getVerifiedActiveUser(['customer']);
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Customer authentication required.' }, { status: 401 });
    }

    const { id } = await context.params;
    const requestId = parsePositiveIntId(id);
    if (!requestId) {
      return NextResponse.json({ ok: false, error: 'Invalid open job ID.' }, { status: 400 });
    }

    await ensureCoreExtensions();

    const result = await withTransaction(async (client) => {
      const reqRes = await client.query<{
        id: number;
        customer_id: number;
        status: string;
      }>(
        `SELECT id, customer_id, status
           FROM public.open_job_requests
          WHERE id = $1
            FOR UPDATE`,
        [requestId]
      );

      const job = reqRes.rows[0];
      if (!job) {
        return { error: 'Open job request not found.', status: 404 as const };
      }
      if (job.customer_id !== user.id) {
        return { error: 'You do not own this open job request.', status: 403 as const };
      }
      if (job.status !== 'open') {
        return {
          error: 'Only active open job requests can be cancelled.',
          status: 409 as const,
        };
      }

      await client.query(
        `UPDATE public.open_job_requests
            SET status = 'cancelled',
                updated_at = NOW()
          WHERE id = $1`,
        [job.id]
      );

      await client.query(
        `UPDATE public.open_job_offers
            SET status = 'rejected'
          WHERE request_id = $1
            AND status = 'pending'`,
        [job.id]
      );

      return { ok: true as const };
    });

    if ('error' in result) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    return NextResponse.json({ ok: true, status: 'cancelled' });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/open-jobs/[id]/cancel error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not cancel open job request.' },
      { status: 500 }
    );
  }
}
