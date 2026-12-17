import { NextResponse } from 'next/server';
import { getVerifiedActiveUser } from '@/lib/auth';
import { seedDemoOpenJobs } from '@/lib/open-jobs-seed';
import { seedDemoProviders } from '@/lib/seed-demo-providers';

export async function POST() {
  try {
    const user = await getVerifiedActiveUser(['admin']);
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
    }

    const summary = await seedDemoProviders();
    const openJobsSummary = await seedDemoOpenJobs();
    return NextResponse.json({ ok: true, summary, openJobsSummary });
  } catch (err) {
    console.error('[LocalFix v2] POST /api/admin/seed-demo error:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not sync demo providers right now.' },
      { status: 500 }
    );
  }
}
