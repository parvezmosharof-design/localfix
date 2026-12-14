import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { fetchAdminOverviewData } from '@/lib/admin-overview-data';

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'admin') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const overview = await fetchAdminOverviewData();
    return NextResponse.json({ ok: true, ...overview });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/admin/overview error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load admin overview.' }, { status: 500 });
  }
}
