import { NextRequest, NextResponse } from 'next/server';
import { withTransaction, dbQuery } from '@/lib/db';
import { attachSessionCookie, dashboardPathForRole, hashPassword } from '@/lib/auth';
import { hasPgErrorCode } from '@/lib/validation';
import type { UserRole } from '@/lib/schema-types';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\-\s]{6,20}$/;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ ok: false, error: 'Invalid request payload.' }, { status: 400 });
    }

    const roleRaw = typeof body.role === 'string' ? body.role.trim().toLowerCase() : 'customer';
    const role: UserRole = roleRaw === 'provider' ? 'provider' : 'customer';

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const passwordConfirm = typeof body.passwordConfirm === 'string' ? body.passwordConfirm : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const serviceArea = typeof body.serviceArea === 'string' ? body.serviceArea.trim() : '';

    const fieldErrors: Record<string, string> = {};

    if (name.length < 3 || name.length > 120) {
      fieldErrors.name = 'Full name must be between 3 and 120 characters.';
    }
    if (!email || email.length > 150 || !EMAIL_RE.test(email)) {
      fieldErrors.email = 'Enter a valid email address (150 characters or fewer).';
    }
    if (phone !== '' && !PHONE_RE.test(phone)) {
      fieldErrors.phone = 'Enter a valid phone number.';
    }
    if (password.length < 8) {
      fieldErrors.password = 'Password must be at least 8 characters.';
    } else if (passwordConfirm !== '' && password !== passwordConfirm) {
      fieldErrors.passwordConfirm = 'The two passwords do not match.';
    }
    if (address === '' && city === '') {
      fieldErrors.address = 'Add a city/area or street address.';
    }
    if (address.length > 500) {
      fieldErrors.address = 'Address must be 500 characters or fewer.';
    }
    if (city.length > 100) {
      fieldErrors.city = 'City must be 100 characters or fewer.';
    }
    if (role === 'provider' && (serviceArea.length < 3 || serviceArea.length > 255)) {
      fieldErrors.serviceArea = 'Describe your service coverage area (3-255 characters).';
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: Object.values(fieldErrors)[0],
          errors: fieldErrors,
        },
        { status: 400 }
      );
    }

    const existing = await dbQuery<{ id: number }>(
      'SELECT id FROM public.users WHERE LOWER(email) = $1 LIMIT 1',
      [email]
    );
    if (existing.rows.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: 'An account with that email already exists.',
          errors: { email: 'An account with that email already exists.' },
        },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);

    const created = await withTransaction(async (client) => {
      const userInsert = await client.query<{
        id: number;
        name: string;
        email: string;
        phone: string | null;
        role: UserRole;
      }>(
        `INSERT INTO public.users (name, email, phone, password, role)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, name, email, phone, role`,
        [name, email, phone || null, passwordHash, role]
      );
      const u = userInsert.rows[0];

      if (role === 'provider') {
        await client.query(
          `INSERT INTO public.provider_profiles
             (user_id, bio, service_area, address, city)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            u.id,
            'New provider on LocalFix',
            serviceArea,
            address !== '' ? address : null,
            city !== '' ? city : null,
          ]
        );
      } else {
        await client.query(
          `INSERT INTO public.customer_profiles (user_id, address, city)
           VALUES ($1, $2, $3)`,
          [u.id, address !== '' ? address : null, city !== '' ? city : null]
        );
      }

      return u;
    });

    if (role === 'provider') {
      try {
        await dbQuery(
          `INSERT INTO public.notifications (user_id, title, message, link, kind)
           SELECT id, $1, $2, $3, 'admin'
             FROM public.users
            WHERE role = 'admin' AND status = 'active'`,
          ['New provider application', `${name} applied to join as a service provider.`, '/admin']
        );
      } catch (notifyErr) {
        console.error('[LocalFix v2] admin notify skipped:', notifyErr);
      }
    }

    const res = NextResponse.json(
      {
        ok: true,
        user: created,
        redirectTo: dashboardPathForRole(created.role),
      },
      { status: 201 }
    );
    attachSessionCookie(res, created);
    return res;
  } catch (err) {
    if (hasPgErrorCode(err, '23505')) {
      return NextResponse.json(
        {
          ok: false,
          error: 'An account with that email already exists.',
          errors: { email: 'An account with that email already exists.' },
        },
        { status: 409 }
      );
    }
    console.error('[LocalFix v2] register error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not create your account right now. Please try again.' },
      { status: 500 }
    );
  }
}
