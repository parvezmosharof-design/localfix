import { NextRequest, NextResponse } from 'next/server';
import { dbQuery } from '@/lib/db';
import { attachSessionCookie, dashboardPathForRole, verifyPassword } from '@/lib/auth';
import type { UserRole, UserStatus } from '@/lib/schema-types';

interface LoginUserRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  password: string;
  role: UserRole;
  status: UserStatus;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as
      | { email?: unknown; password?: unknown }
      | null;

    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { ok: false, error: 'Enter both your email address and password.' },
        { status: 400 }
      );
    }

    const result = await dbQuery<LoginUserRow>(
      `SELECT id, name, email, phone, password, role, status
         FROM public.users
        WHERE LOWER(email) = $1
        LIMIT 1`,
      [email]
    );

    const user = result.rows[0];
    if (!user) {
      return NextResponse.json(
        { ok: false, error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    const passwordValid = await verifyPassword(password, user.password);
    if (!passwordValid) {
      return NextResponse.json(
        { ok: false, error: 'Invalid email or password.' },
        { status: 401 }
      );
    }

    if (user.status !== 'active') {
      return NextResponse.json(
        { ok: false, error: 'This account has been blocked. Please contact support.' },
        { status: 403 }
      );
    }

    await dbQuery('UPDATE public.users SET last_login_at = NOW() WHERE id = $1', [user.id]);

    const sessionUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
    };

    const res = NextResponse.json({
      ok: true,
      user: sessionUser,
      redirectTo: dashboardPathForRole(user.role),
    });
    attachSessionCookie(res, sessionUser);
    return res;
  } catch (err) {
    console.error('[LocalFix v2] login error:', err);
    return NextResponse.json(
      { ok: false, error: 'Sign-in service temporarily unavailable. Please try again.' },
      { status: 500 }
    );
  }
}
