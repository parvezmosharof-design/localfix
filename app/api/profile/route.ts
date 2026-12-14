import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, withTransaction } from '@/lib/db';

const PHONE_RE = /^[0-9+\-\s]{6,20}$/;

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    let city = '';
    let address = '';
    let serviceArea = '';
    let bio = '';

    if (user.role === 'customer') {
      const cpRes = await dbQuery<{ city: string | null; address: string | null }>(
        'SELECT city, address FROM public.customer_profiles WHERE user_id = $1 LIMIT 1',
        [user.id]
      );
      city = cpRes.rows[0]?.city ?? '';
      address = cpRes.rows[0]?.address ?? '';
    } else if (user.role === 'provider') {
      const ppRes = await dbQuery<{
        city: string | null;
        address: string | null;
        service_area: string | null;
        bio: string | null;
      }>(
        'SELECT city, address, service_area, bio FROM public.provider_profiles WHERE user_id = $1 LIMIT 1',
        [user.id]
      );
      city = ppRes.rows[0]?.city ?? '';
      address = ppRes.rows[0]?.address ?? '';
      serviceArea = ppRes.rows[0]?.service_area ?? '';
      bio = ppRes.rows[0]?.bio ?? '';
    }

    return NextResponse.json({
      ok: true,
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone ?? '',
        role: user.role,
        city,
        address,
        serviceArea,
        bio,
      },
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/profile error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load profile.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) {
      return NextResponse.json({ ok: false, error: 'Invalid payload.' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const serviceArea = typeof body.serviceArea === 'string' ? body.serviceArea.trim() : '';
    const bio = typeof body.bio === 'string' ? body.bio.trim() : '';

    if (name.length < 3 || name.length > 120) {
      return NextResponse.json(
        { ok: false, error: 'Name must be between 3 and 120 characters.' },
        { status: 400 }
      );
    }
    if (phone !== '' && !PHONE_RE.test(phone)) {
      return NextResponse.json({ ok: false, error: 'Enter a valid phone number.' }, { status: 400 });
    }
    if (city.length > 100 || address.length > 500 || serviceArea.length > 255 || bio.length > 1000) {
      return NextResponse.json({ ok: false, error: 'One or more fields are too long.' }, { status: 400 });
    }

    const updatedUser = await withTransaction(async (client) => {
      const uRes = await client.query<{
        id: number;
        name: string;
        email: string;
        phone: string | null;
        role: 'customer' | 'provider' | 'admin';
      }>(
        `UPDATE public.users
            SET name = $1,
                phone = $2
          WHERE id = $3
          RETURNING id, name, email, phone, role`,
        [name, phone !== '' ? phone : null, user.id]
      );

      if (user.role === 'customer') {
        await client.query(
          `INSERT INTO public.customer_profiles (user_id, address, city)
           VALUES ($1, $2, $3)
           ON CONFLICT (user_id) DO UPDATE
             SET address = EXCLUDED.address,
                 city = EXCLUDED.city`,
          [user.id, address !== '' ? address : null, city !== '' ? city : null]
        );
      } else if (user.role === 'provider') {
        await client.query(
          `INSERT INTO public.provider_profiles (user_id, bio, service_area, address, city)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (user_id) DO UPDATE
             SET bio = COALESCE(NULLIF(EXCLUDED.bio, ''), public.provider_profiles.bio),
                 service_area = COALESCE(NULLIF(EXCLUDED.service_area, ''), public.provider_profiles.service_area),
                 address = EXCLUDED.address,
                 city = EXCLUDED.city`,
          [
            user.id,
            bio,
            serviceArea,
            address !== '' ? address : null,
            city !== '' ? city : null,
          ]
        );
      }

      return uRes.rows[0];
    });

    const res = NextResponse.json({ ok: true, user: updatedUser });
    attachSessionCookie(res, updatedUser);
    return res;
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/profile error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to update profile.' }, { status: 500 });
  }
}
