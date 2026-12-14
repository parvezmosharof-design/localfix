import { NextResponse } from 'next/server';
import { clearSessionCookie, getVerifiedActiveUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      const res = NextResponse.json({ ok: false, user: null }, { status: 401 });
      clearSessionCookie(res);
      return res;
    }
    return NextResponse.json({ ok: true, user });
  } catch (err) {
    console.error('[LocalFix v2] auth/me error:', err);
    return NextResponse.json({ ok: false, error: 'Session verification failed.' }, { status: 500 });
  }
}
