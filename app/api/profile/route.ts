import { NextRequest, NextResponse } from 'next/server';
import { attachSessionCookie, getVerifiedActiveUser } from '@/lib/auth';
import { dbQuery, ensureCoreExtensions, withTransaction } from '@/lib/db';
import type { VerificationStatus } from '@/lib/schema-types';
import { validateOptionalImageDataUrl } from '@/lib/validation';

const PHONE_RE = /^[0-9+\-\s]{6,20}$/;
const MAX_AVATAR_LENGTH = 120_000;
const MAX_DOC_LENGTH = 140_000;

export async function GET() {
  try {
    await ensureCoreExtensions();
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    let city = '';
    let address = '';
    let serviceArea = '';
    let bio = '';
    let nidNumber = '';
    let nidDocumentUrl = '';
    let certificateTitle = '';
    let certificateUrl = '';
    let portfolioSummary = '';
    let experienceYears = 0;
    let verificationStatus: VerificationStatus = 'pending';
    let nidVerified = false;
    let certificateVerified = false;
    let tradeTestPassed = false;
    let verificationNotes = '';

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
        nid_number: string | null;
        id_number: string | null;
        nid_document_url: string | null;
        certificate_title: string | null;
        certificate_url: string | null;
        portfolio_summary: string | null;
        experience_years: number;
        verification_status: VerificationStatus;
        nid_verified: boolean;
        certificate_verified: boolean;
        trade_test_passed: boolean;
        verification_notes: string | null;
      }>(
        `SELECT city, address, service_area, bio,
                nid_number, id_number, nid_document_url,
                certificate_title, certificate_url, portfolio_summary,
                COALESCE(experience_years, 0) AS experience_years,
                verification_status,
                COALESCE(nid_verified, FALSE) AS nid_verified,
                COALESCE(certificate_verified, FALSE) AS certificate_verified,
                COALESCE(trade_test_passed, FALSE) AS trade_test_passed,
                verification_notes
           FROM public.provider_profiles
          WHERE user_id = $1
          LIMIT 1`,
        [user.id]
      );
      const row = ppRes.rows[0];
      if (row) {
        city = row.city ?? '';
        address = row.address ?? '';
        serviceArea = row.service_area ?? '';
        bio = row.bio ?? '';
        nidNumber = row.nid_number ?? row.id_number ?? '';
        nidDocumentUrl = row.nid_document_url ?? '';
        certificateTitle = row.certificate_title ?? '';
        certificateUrl = row.certificate_url ?? '';
        portfolioSummary = row.portfolio_summary ?? '';
        experienceYears = Number(row.experience_years) || 0;
        verificationStatus = row.verification_status;
        nidVerified = Boolean(row.nid_verified);
        certificateVerified = Boolean(row.certificate_verified);
        tradeTestPassed = Boolean(row.trade_test_passed);
        verificationNotes = row.verification_notes ?? '';
      }
    }

    return NextResponse.json({
      ok: true,
      profile: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone ?? '',
        avatarUrl: user.avatarUrl ?? '',
        role: user.role,
        city,
        address,
        serviceArea,
        bio,
        nidNumber,
        nidDocumentUrl,
        certificateTitle,
        certificateUrl,
        portfolioSummary,
        experienceYears,
        verificationStatus,
        nidVerified,
        certificateVerified,
        tradeTestPassed,
        verificationNotes,
      },
    });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/profile error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load profile.' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    await ensureCoreExtensions();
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

    const hasAvatarUpdate = Object.hasOwn(body, 'avatarUrl');
    let nextAvatarValue: string | null = null;
    if (hasAvatarUpdate) {
      const checked = validateOptionalImageDataUrl(body.avatarUrl, MAX_AVATAR_LENGTH, 'Profile photo');
      if (!checked.ok) {
        return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
      }
      nextAvatarValue = checked.value;
    }

    // Provider skill-proof inputs (only persisted when role === 'provider')
    const nidNumber = typeof body.nidNumber === 'string' ? body.nidNumber.trim() : '';
    const certificateTitle =
      typeof body.certificateTitle === 'string' ? body.certificateTitle.trim() : '';
    const portfolioSummary =
      typeof body.portfolioSummary === 'string' ? body.portfolioSummary.trim() : '';
    const hasExpInput = Object.hasOwn(body, 'experienceYears');
    const expParsed = Number(body.experienceYears);
    const experienceYears =
      hasExpInput && Number.isFinite(expParsed)
        ? Math.max(0, Math.min(60, Math.round(expParsed)))
        : null;

    const hasNidDocUpdate = Object.hasOwn(body, 'nidDocumentUrl');
    let nextNidDocValue: string | null = null;
    if (hasNidDocUpdate) {
      const checked = validateOptionalImageDataUrl(
        body.nidDocumentUrl,
        MAX_DOC_LENGTH,
        'NID document photo'
      );
      if (!checked.ok) {
        return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
      }
      nextNidDocValue = checked.value;
    }

    const hasCertDocUpdate = Object.hasOwn(body, 'certificateUrl');
    let nextCertDocValue: string | null = null;
    if (hasCertDocUpdate) {
      const checked = validateOptionalImageDataUrl(
        body.certificateUrl,
        MAX_DOC_LENGTH,
        'Certificate photo'
      );
      if (!checked.ok) {
        return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
      }
      nextCertDocValue = checked.value;
    }

    if (name.length < 3 || name.length > 120) {
      return NextResponse.json(
        { ok: false, error: 'Name must be between 3 and 120 characters.' },
        { status: 400 }
      );
    }
    if (phone !== '' && !PHONE_RE.test(phone)) {
      return NextResponse.json({ ok: false, error: 'Enter a valid phone number.' }, { status: 400 });
    }
    if (
      city.length > 100 ||
      address.length > 500 ||
      serviceArea.length > 255 ||
      bio.length > 1000 ||
      nidNumber.length > 50 ||
      certificateTitle.length > 180 ||
      portfolioSummary.length > 2000
    ) {
      return NextResponse.json({ ok: false, error: 'One or more fields are too long.' }, { status: 400 });
    }

    const updatedUser = await withTransaction(async (client) => {
      const uRes = await client.query<{
        id: number;
        name: string;
        email: string;
        phone: string | null;
        role: 'customer' | 'provider' | 'admin';
        avatar_url: string | null;
      }>(
        `UPDATE public.users
            SET name = $1,
                phone = $2,
                avatar_url = CASE WHEN $4::boolean THEN $3 ELSE avatar_url END
          WHERE id = $5
          RETURNING id, name, email, phone, role, avatar_url`,
        [name, phone !== '' ? phone : null, nextAvatarValue, hasAvatarUpdate, user.id]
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
          `INSERT INTO public.provider_profiles
             (user_id, bio, service_area, address, city,
              nid_number, id_number, experience_years, certificate_title, portfolio_summary,
              nid_document_url, certificate_url)
           VALUES ($1, $2, $3, $4, $5, $6, $6, COALESCE($7, 0), $8, $9, $10, $11)
           ON CONFLICT (user_id) DO UPDATE
             SET bio = COALESCE(NULLIF(EXCLUDED.bio, ''), public.provider_profiles.bio),
                 service_area = COALESCE(NULLIF(EXCLUDED.service_area, ''), public.provider_profiles.service_area),
                 address = EXCLUDED.address,
                 city = EXCLUDED.city,
                 nid_number = CASE
                   WHEN $12::boolean THEN NULLIF($6, '')
                   ELSE public.provider_profiles.nid_number
                 END,
                 id_number = CASE
                   WHEN $12::boolean THEN COALESCE(NULLIF($6, ''), public.provider_profiles.id_number)
                   ELSE public.provider_profiles.id_number
                 END,
                 experience_years = COALESCE($7, public.provider_profiles.experience_years),
                 certificate_title = CASE
                   WHEN $13::boolean THEN NULLIF($8, '')
                   ELSE public.provider_profiles.certificate_title
                 END,
                 portfolio_summary = CASE
                   WHEN $14::boolean THEN NULLIF($9, '')
                   ELSE public.provider_profiles.portfolio_summary
                 END,
                 nid_document_url = CASE
                   WHEN $15::boolean THEN $10
                   ELSE public.provider_profiles.nid_document_url
                 END,
                 certificate_url = CASE
                   WHEN $16::boolean THEN $11
                   ELSE public.provider_profiles.certificate_url
                 END`,
          [
            user.id,
            bio,
            serviceArea,
            address !== '' ? address : null,
            city !== '' ? city : null,
            nidNumber,
            experienceYears,
            certificateTitle,
            portfolioSummary,
            nextNidDocValue,
            nextCertDocValue,
            Object.hasOwn(body, 'nidNumber'),
            Object.hasOwn(body, 'certificateTitle'),
            Object.hasOwn(body, 'portfolioSummary'),
            hasNidDocUpdate,
            hasCertDocUpdate,
          ]
        );
      }

      return uRes.rows[0];
    });

    const cookieSafeUser = {
      id: updatedUser.id,
      name: updatedUser.name,
      email: updatedUser.email,
      phone: updatedUser.phone,
      role: updatedUser.role,
    };
    const res = NextResponse.json({
      ok: true,
      user: { ...cookieSafeUser, avatarUrl: updatedUser.avatar_url ?? null },
      avatarUrl: updatedUser.avatar_url ?? '',
    });
    attachSessionCookie(res, cookieSafeUser);
    return res;
  } catch (err) {
    console.error('[LocalFix v2] PATCH /api/profile error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to update profile.' }, { status: 500 });
  }
}
