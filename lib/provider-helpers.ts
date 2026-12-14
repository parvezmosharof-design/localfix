import { dbQuery, ensureCoreExtensions } from './db';
import type { ProviderProfileRow } from './schema-types';

export async function getOrCreateProviderProfile(userId: number): Promise<ProviderProfileRow> {
  await ensureCoreExtensions();
  const existing = await dbQuery<ProviderProfileRow>(
    'SELECT * FROM public.provider_profiles WHERE user_id = $1 LIMIT 1',
    [userId]
  );
  if (existing.rows[0]) {
    return existing.rows[0];
  }

  const inserted = await dbQuery<ProviderProfileRow>(
    `INSERT INTO public.provider_profiles (user_id, bio)
     VALUES ($1, 'New provider on LocalFix')
     ON CONFLICT (user_id) DO UPDATE SET user_id = EXCLUDED.user_id
     RETURNING *`,
    [userId]
  );
  return inserted.rows[0];
}
