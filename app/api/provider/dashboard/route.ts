import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { fetchProviderDashboardData } from '@/lib/provider-dashboard-data';

export async function GET() {
  try {
    const user = await getVerifiedActiveUser();
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }
    if (user.role !== 'provider') {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const data = await fetchProviderDashboardData(user.id);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    console.error('[LocalFix v2] GET /api/provider/dashboard error:', err);
    return NextResponse.json({ ok: false, error: 'Failed to load provider dashboard.' }, { status: 500 });
  }
}
