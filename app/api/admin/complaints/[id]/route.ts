import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { withTransaction } from '@/lib/db';
import { parsePositiveIntId } from '@/lib/validation';
import type { ComplaintStatus } from '@/lib/schema-types';

function normalizeComplaintStatus(raw: unknown): { dbStatus: ComplaintStatus; dismissed: boolean } | null {
  if (typeof raw !== 'string') return null;
  const v = raw.trim().toLowerCase();
  if (v === 'open') return { dbStatus: 'open', dismissed: false };
  if (v === 'investigating' || v === 'in_review') return { dbStatus: 'investigating', dismissed: false };
  if (v === 'resolved') return { dbStatus: 'resolved', dismissed: false };
  if (v === 'dismissed') return { dbStatus: 'resolved', dismissed: true };
  return null;
}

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
    const complaintId = parsePositiveIntId(rawId);
    if (!complaintId) {
      return NextResponse.json({ ok: false, error: 'Invalid complaint ID.' }, { status: 400 });
    }

    const body = (await req.json().catch(() => null)) as {
      status?: unknown;
      adminNote?: unknown;
      markRefunded?: unknown;
    } | null;

    const normalized = normalizeComplaintStatus(body?.status);
    if (!normalized) {
      return NextResponse.json({ ok: false, error: 'Invalid complaint status.' }, { status: 400 });
    }

    let adminResponse =
      typeof body?.adminNote === 'string' && body.adminNote.trim() !== ''
        ? body.adminNote.trim().slice(0, 1500)
        : null;

    if (normalized.dismissed) {
      adminResponse = adminResponse
        ? `[Dismissed] ${adminResponse}`.slice(0, 1500)
        : 'Dismissed after admin review.';
    }

    const markRefunded = Boolean(body?.markRefunded);

    const outcome = await withTransaction(async (client) => {
      const checkRes = await client.query<{
        id: number;
        user_id: number;
        booking_id: number | null;
      }>(
        'SELECT id, user_id, booking_id FROM public.complaints WHERE id = $1 FOR UPDATE',
        [complaintId]
      );
      const complaint = checkRes.rows[0];
      if (!complaint) return { notFound: true as const };

      if (normalized.dbStatus === 'resolved') {
        await client.query(
          `UPDATE public.complaints
              SET status = 'resolved',
                  admin_response = COALESCE($1, admin_response),
                  handled_by = $2,
                  resolved_at = COALESCE(resolved_at, NOW())
            WHERE id = $3`,
          [adminResponse, user.id, complaintId]
        );
      } else {
        await client.query(
          `UPDATE public.complaints
              SET status = $1,
                  admin_response = COALESCE($2, admin_response),
                  handled_by = $3,
                  resolved_at = NULL
            WHERE id = $4`,
          [normalized.dbStatus, adminResponse, user.id, complaintId]
        );
      }

      if (markRefunded && complaint.booking_id !== null) {
        await client.query(
          `UPDATE public.bookings
              SET payment_status = 'refunded'
            WHERE id = $1`,
          [complaint.booking_id]
        );
        await client.query(
          `UPDATE public.payments
              SET status = 'refunded',
                  refund_ref = COALESCE(refund_ref, $1)
            WHERE booking_id = $2 AND status = 'paid'`,
          [`REF-ADM-${complaint.booking_id}`, complaint.booking_id]
        );
      }

      await client.query(
        `INSERT INTO public.notifications (user_id, title, message, link, kind)
         VALUES ($1, $2, $3, $4, 'complaint')`,
        [
          complaint.user_id,
          `Update on complaint #${complaintId}`,
          adminResponse ?? `Status updated to ${normalized.dbStatus}.`,
          complaint.booking_id ? `/bookings/${complaint.booking_id}` : '/profile',
        ]
      );

      return { notFound: false as const };
    });

    if (outcome.notFound) {
      return NextResponse.json({ ok: false, error: 'Complaint not found.' }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      id: complaintId,
      status: normalized.dbStatus,
      adminResponse,
      markRefunded,
    });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/admin/complaints/[id] error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to update complaint.' }, { status: 500 });
  }
}
