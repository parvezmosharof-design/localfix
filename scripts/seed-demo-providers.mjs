import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { seedDemoProvidersWithClient } from '../lib/seed-demo-core.mjs';

function loadEnvFileIfPresent(filename) {
  const fullPath = path.resolve(process.cwd(), filename);
  if (!fs.existsSync(fullPath)) return;
  const content = fs.readFileSync(fullPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFileIfPresent('.env.local');
loadEnvFileIfPresent('.env');

function buildPoolConfig() {
  const rawUrl = process.env.DATABASE_URL?.trim();
  const sslEnv = (process.env.LOCALFIX_DB_SSLMODE ?? process.env.DB_SSLMODE ?? 'require').toLowerCase();

  if (rawUrl) {
    const parsed = new URL(rawUrl);
    const qSsl = (parsed.searchParams.get('sslmode') ?? sslEnv).toLowerCase();
    parsed.searchParams.delete('sslmode');
    const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return {
      connectionString: parsed.toString(),
      ssl: qSsl === 'disable' || (isLocal && !parsed.searchParams.has('sslmode')) ? false : { rejectUnauthorized: false },
    };
  }

  const host = (process.env.LOCALFIX_DB_HOST ?? process.env.DB_HOST ?? '').trim();
  const port = Number.parseInt(process.env.LOCALFIX_DB_PORT ?? process.env.DB_PORT ?? '5432', 10);
  const database = (process.env.LOCALFIX_DB_NAME ?? process.env.DB_NAME ?? 'postgres').trim();
  const user = (process.env.LOCALFIX_DB_USER ?? process.env.DB_USER ?? '').trim();
  const password = process.env.LOCALFIX_DB_PASS ?? process.env.DB_PASS ?? '';

  if (!host || !user || !password) {
    throw new Error('DATABASE_URL or LOCALFIX_DB_* credentials are missing.');
  }
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  return {
    host,
    port,
    database,
    user,
    password,
    ssl: sslEnv === 'disable' || isLocal ? false : { rejectUnauthorized: false },
  };
}

async function main() {
  const pool = new pg.Pool(buildPoolConfig());
  const client = await pool.connect();
  try {
    await client.query('ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL');
    await client.query(
      `ALTER TABLE public.provider_profiles
         ADD COLUMN IF NOT EXISTS nid_number VARCHAR(50) NULL,
         ADD COLUMN IF NOT EXISTS nid_document_url TEXT NULL,
         ADD COLUMN IF NOT EXISTS certificate_title VARCHAR(180) NULL,
         ADD COLUMN IF NOT EXISTS certificate_url TEXT NULL,
         ADD COLUMN IF NOT EXISTS portfolio_summary TEXT NULL,
         ADD COLUMN IF NOT EXISTS nid_verified BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS certificate_verified BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS trade_test_passed BOOLEAN NOT NULL DEFAULT FALSE,
         ADD COLUMN IF NOT EXISTS verification_notes TEXT NULL`
    );
    const passwordHash = await bcrypt.hash('password', 10);
    await client.query('BEGIN');
    const summary = await seedDemoProvidersWithClient(client, { passwordHash });
    await client.query('COMMIT');
    console.log('[LocalFix seed] Demo providers synced:', JSON.stringify(summary));
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors during CLI error handling.
    }
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('[LocalFix seed] Failed:', err.message || err);
  process.exit(1);
});
