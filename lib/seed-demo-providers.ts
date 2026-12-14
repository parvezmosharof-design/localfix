import bcrypt from 'bcryptjs';
import { ensureCoreExtensions, withTransaction } from './db';
import { seedDemoProvidersWithClient } from './seed-demo-core.mjs';

export interface SeedDemoSummary {
  seededProvidersCount: number;
  onlineProvidersCount: number;
  activeServicesCount: number;
  serviceOffersUpserted: number;
  bookingsInserted: number;
  reviewsInserted: number;
}

export async function seedDemoProviders(): Promise<SeedDemoSummary> {
  await ensureCoreExtensions();
  const passwordHash = await bcrypt.hash('password', 10);
  return withTransaction((client) => seedDemoProvidersWithClient(client, { passwordHash }));
}
