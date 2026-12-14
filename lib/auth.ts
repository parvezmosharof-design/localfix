import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { dbQuery, ensureCoreExtensions } from './db';
import type { SessionUser, UserRole } from './schema-types';

export const SESSION_COOKIE_NAME = 'lf_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface SessionPayload {
  sub: number;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  exp: number;
}

function getSigningSecret(): string {
  const explicit =
    process.env.AUTH_SECRET?.trim() || process.env.LOCALFIX_AUTH_SECRET?.trim();
  if (explicit) {
    return explicit;
  }

  const dbMaterial =
    process.env.DATABASE_URL?.trim() ||
    process.env.LOCALFIX_DB_PASS ||
    process.env.DB_PASS ||
    '';

  if (dbMaterial) {
    return crypto
      .createHmac('sha256', 'localfix-v2-session-key')
      .update(dbMaterial)
      .digest('hex');
  }

  if (process.env.NODE_ENV === 'production') {
    console.warn('[LocalFix] AUTH_SECRET and database credentials missing during key derivation.');
  }
  return 'localfix-dev-only-cookie-secret';
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(user: SessionUser): string {
  const payload: SessionPayload = {
    sub: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(payloadB64);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) {
    return null;
  }
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) {
    return null;
  }

  const payloadB64 = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!payloadB64 || !sig) {
    return null;
  }

  const expected = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, 'base64url').toString('utf8')
    ) as Partial<SessionPayload>;

    if (
      typeof parsed.sub !== 'number' ||
      typeof parsed.name !== 'string' ||
      typeof parsed.email !== 'string' ||
      (parsed.role !== 'customer' && parsed.role !== 'provider' && parsed.role !== 'admin') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }

    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      id: parsed.sub,
      name: parsed.name,
      email: parsed.email,
      phone: typeof parsed.phone === 'string' ? parsed.phone : null,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(raw);
}

/**
 * Fetches fresh active user status/role from Supabase for protected routes
 * without any php_sessions write overhead.
 */
export async function getVerifiedActiveUser(allowedRoles?: UserRole[]): Promise<SessionUser | null> {
  const session = await getSessionUser();
  if (!session) {
    return null;
  }

  await ensureCoreExtensions();

  const res = await dbQuery<{
    id: number;
    name: string;
    email: string;
    phone: string | null;
    role: UserRole;
    status: string;
    avatar_url: string | null;
  }>(
    'SELECT id, name, email, phone, role, status, avatar_url FROM public.users WHERE id = $1 LIMIT 1',
    [session.id]
  );

  const row = res.rows[0];
  if (!row || row.status !== 'active') {
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(row.role)) {
    return null;
  }

  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    avatarUrl: row.avatar_url ?? null,
  };
}

export function attachSessionCookie(res: NextResponse, user: SessionUser): void {
  const token = createSessionToken(user);
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

/**
 * Normalizes PHP bcrypt `$2y$` / `$2x$` hashes to `$2a$` so bcryptjs
 * verifies all existing Supabase user accounts without resetting passwords.
 */
export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  if (!plainPassword || !storedHash) {
    return false;
  }
  const normalized = storedHash.replace(/^\$2[yx]\$/, '$2a$');
  try {
    return await bcrypt.compare(plainPassword, normalized);
  } catch {
    return false;
  }
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return bcrypt.hash(plainPassword, 10);
}

export function dashboardPathForRole(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'provider':
      return '/provider';
    default:
      return '/customer';
  }
}
