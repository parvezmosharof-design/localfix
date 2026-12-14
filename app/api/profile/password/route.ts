import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedActiveUser, hashPassword, verifyPassword } from '@/lib/auth';
import { dbQuery } from '@/lib/db';

export async function POST(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as {
      currentPassword?: unknown;
      newPassword?: unknown;
      confirmPassword?: unknown;
    } | null;

    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    const confirmPassword = typeof body?.confirmPassword === 'string' ? body.confirmPassword : '';

    if (!currentPassword) {
      return NextResponse.json(
        { ok: false, error: 'Please enter your current password.' },
        { status: 400 }
      );
    }

    if (newPassword.length < 6 || newPassword.length > 128) {
      return NextResponse.json(
        { ok: false, error: 'New password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { ok: false, error: 'New password and confirm password do not match.' },
        { status: 400 }
      );
    }

    const res = await dbQuery<{ password: string }>(
      'SELECT password FROM public.users WHERE id = $1 LIMIT 1',
      [user.id]
    );

    const row = res.rows[0];
    if (!row) {
      return NextResponse.json({ ok: false, error: 'User record not found.' }, { status: 404 });
    }

    const validCurrent = await verifyPassword(currentPassword, row.password);
    if (!validCurrent) {
      return NextResponse.json(
        { ok: false, error: 'Current password is incorrect.' },
        { status: 400 }
      );
    }

    const nextHash = await hashPassword(newPassword);
    await dbQuery('UPDATE public.users SET password = $1 WHERE id = $2', [nextHash, user.id]);

    return NextResponse.json({
      ok: true,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/profile/password error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update password right now. Please try again.' },
      { status: 500 }
    );
  }
}
