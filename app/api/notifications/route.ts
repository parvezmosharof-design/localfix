import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery } from '@/lib/db';
import { parsePositiveIntId, toIsoStringSafe } from '@/lib/validation';

interface NotificationApiRow {
  id: number;
  title: string;
  message: string | null;
  link: string | null;
  kind: string;
  is_read: number;
  created_at: string;
}

function normalizeNotificationLink(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (trimmed.startsWith('/')) return trimmed;

  const bookingMatch = trimmed.match(/booking\.php\?id=(\d+)/i);
  if (bookingMatch) return `/bookings/${bookingMatch[1]}`;
  if (trimmed.includes('provider/bookings.php')) return '/provider/bookings';
  if (trimmed.includes('provider/services.php')) return '/provider/services';
  if (trimmed.includes('provider/index.php')) return '/provider';
  if (trimmed.includes('customer/bookings.php')) return '/customer/bookings';
  if (trimmed.includes('customer/index.php')) return '/customer';
  if (trimmed.includes('admin/providers.php')) return '/admin/providers';
  if (trimmed.includes('admin/bookings.php')) return '/admin/bookings';
  if (trimmed.includes('admin/complaints.php')) return '/admin/complaints';
  if (trimmed.includes('admin/')) return '/admin';
  if (trimmed.includes('profile.php')) return '/profile';
  return '/';
}

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const [itemsRes, unreadRes] = await Promise.all([
      dbQuery<NotificationApiRow>(
        `SELECT id, title, message, link, kind, is_read, created_at
           FROM public.notifications
          WHERE user_id = $1
          ORDER BY created_at DESC, id DESC
          LIMIT 15`,
        [user.id]
      ),
      dbQuery<{ cnt: string }>(
        'SELECT COUNT(*) AS cnt FROM public.notifications WHERE user_id = $1 AND is_read = 0',
        [user.id]
      ),
    ]);

    return NextResponse.json({
      ok: true,
      unreadCount: Number(unreadRes.rows[0]?.cnt ?? 0),
      notifications: itemsRes.rows.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        link: normalizeNotificationLink(n.link),
        kind: n.kind,
        isRead: n.is_read === 1,
        createdAt: toIsoStringSafe(n.created_at),
      })),
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/notifications error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load notifications.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as {
      id?: unknown;
      markAll?: unknown;
    } | null;

    if (body?.markAll) {
      await dbQuery('UPDATE public.notifications SET is_read = 1 WHERE user_id = $1 AND is_read = 0', [
        user.id,
      ]);
      return NextResponse.json({ ok: true, unreadCount: 0 });
    }

    const id = parsePositiveIntId(body?.id);
    if (id) {
      await dbQuery('UPDATE public.notifications SET is_read = 1 WHERE id = $1 AND user_id = $2', [
        id,
        user.id,
      ]);
    }

    const unreadRes = await dbQuery<{ cnt: string }>(
      'SELECT COUNT(*) AS cnt FROM public.notifications WHERE user_id = $1 AND is_read = 0',
      [user.id]
    );
    return NextResponse.json({
      ok: true,
      unreadCount: Number(unreadRes.rows[0]?.cnt ?? 0),
    });
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/notifications error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to update notifications.' }, { status: 500 });
  }
}
