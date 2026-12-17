import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

declare global {
  var __localfixPgPool: Pool | undefined;
  var __localfixCoreExtPromise: Promise<void> | null | undefined;
}

interface ResolvedDbConfig {
  connectionString?: string;
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  ssl: false | { rejectUnauthorized: boolean };
}

function parseSslMode(rawSslMode: string | undefined, host: string | undefined): false | { rejectUnauthorized: boolean } {
  const mode = (rawSslMode ?? '').trim().toLowerCase();
  if (mode === 'disable') {
    return false;
  }
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  if (mode === '' && isLocalHost) {
    return false;
  }
  return { rejectUnauthorized: false };
}

function buildDbConfig(): ResolvedDbConfig {
  const rawUrl = process.env.DATABASE_URL?.trim();
  const sslModeEnv = process.env.LOCALFIX_DB_SSLMODE ?? process.env.DB_SSLMODE;

  if (rawUrl) {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      throw new Error('DATABASE_URL must be a valid PostgreSQL connection string.');
    }

    const querySsl = parsed.searchParams.get('sslmode') ?? undefined;
    // Strip sslmode from URL so pg honors our explicit ssl config cleanly with Supabase Pooler.
    parsed.searchParams.delete('sslmode');

    return {
      connectionString: parsed.toString(),
      ssl: parseSslMode(querySsl ?? sslModeEnv ?? 'require', parsed.hostname),
    };
  }

  const host = (process.env.LOCALFIX_DB_HOST ?? process.env.DB_HOST ?? '').trim();
  const portRaw = (process.env.LOCALFIX_DB_PORT ?? process.env.DB_PORT ?? '5432').trim();
  const database = (process.env.LOCALFIX_DB_NAME ?? process.env.DB_NAME ?? 'postgres').trim();
  const user = (process.env.LOCALFIX_DB_USER ?? process.env.DB_USER ?? '').trim();
  const password = process.env.LOCALFIX_DB_PASS ?? process.env.DB_PASS ?? '';

  if (!host || !user || !password) {
    throw new Error(
      'Database configuration missing. Set DATABASE_URL or LOCALFIX_DB_HOST, LOCALFIX_DB_PORT, LOCALFIX_DB_NAME, LOCALFIX_DB_USER, and LOCALFIX_DB_PASS.'
    );
  }

  const port = Number.parseInt(portRaw, 10);
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('LOCALFIX_DB_PORT must be a positive integer.');
  }

  return {
    host,
    port,
    database,
    user,
    password,
    ssl: parseSslMode(sslModeEnv ?? 'require', host),
  };
}

export function getPool(): Pool {
  if (!global.__localfixPgPool) {
    const cfg = buildDbConfig();
    global.__localfixPgPool = new Pool({
      ...cfg,
      max: 2,
      idleTimeoutMillis: 5_000,
      connectionTimeoutMillis: 10_000,
      allowExitOnIdle: true,
    });
  }
  return global.__localfixPgPool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params);
}

/**
 * Ensures additive runtime schema extensions exist once per cold start
 * so live serverless deployments stay crash-free before manual SQL runs.
 */
export async function ensureCoreExtensions(): Promise<void> {
  if (!global.__localfixCoreExtPromise) {
    global.__localfixCoreExtPromise = Promise.all([
      dbQuery('ALTER TABLE public.users ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL'),
      dbQuery(
        `ALTER TABLE public.provider_profiles
           ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT FALSE,
           ADD COLUMN IF NOT EXISTS current_lat DOUBLE PRECISION NULL,
           ADD COLUMN IF NOT EXISTS current_lng DOUBLE PRECISION NULL,
           ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ NULL,
           ADD COLUMN IF NOT EXISTS nid_number VARCHAR(50) NULL,
           ADD COLUMN IF NOT EXISTS nid_document_url TEXT NULL,
           ADD COLUMN IF NOT EXISTS certificate_title VARCHAR(180) NULL,
           ADD COLUMN IF NOT EXISTS certificate_url TEXT NULL,
           ADD COLUMN IF NOT EXISTS portfolio_summary TEXT NULL,
           ADD COLUMN IF NOT EXISTS experience_years INTEGER NOT NULL DEFAULT 0,
           ADD COLUMN IF NOT EXISTS nid_verified BOOLEAN NOT NULL DEFAULT FALSE,
           ADD COLUMN IF NOT EXISTS certificate_verified BOOLEAN NOT NULL DEFAULT FALSE,
           ADD COLUMN IF NOT EXISTS trade_test_passed BOOLEAN NOT NULL DEFAULT FALSE,
           ADD COLUMN IF NOT EXISTS verification_notes TEXT NULL,
           ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ NULL`
      ),
      dbQuery(
        `ALTER TABLE public.bookings
           ADD COLUMN IF NOT EXISTS start_otp VARCHAR(6) NULL,
           ADD COLUMN IF NOT EXISTS otp_verified_at TIMESTAMPTZ NULL,
           ADD COLUMN IF NOT EXISTS problem_photo_url TEXT NULL,
           ADD COLUMN IF NOT EXISTS is_urgent BOOLEAN NOT NULL DEFAULT FALSE`
      ),
      dbQuery(
        `ALTER TABLE public.payments
           ADD COLUMN IF NOT EXISTS invoice_no VARCHAR(30) NULL,
           ADD COLUMN IF NOT EXISTS method VARCHAR(50) NULL,
           ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'paid',
           ADD COLUMN IF NOT EXISTS transaction_ref VARCHAR(100) NULL,
           ADD COLUMN IF NOT EXISTS refund_ref VARCHAR(100) NULL`
      ),
    ])
      .then(() =>
        Promise.all([
          dbQuery(
            `UPDATE public.provider_profiles
                SET nid_verified = TRUE,
                    certificate_verified = TRUE,
                    trade_test_passed = TRUE,
                    experience_years = GREATEST(COALESCE(experience_years, 0), 3),
                    certificate_title = COALESCE(NULLIF(certificate_title, ''), 'BTEB Trade Certified'),
                    nid_number = COALESCE(NULLIF(nid_number, ''), NULLIF(id_number, '')),
                    verified_at = COALESCE(verified_at, NOW())
              WHERE verification_status = 'verified'
                AND nid_verified IS NOT TRUE`
          ),
          dbQuery(
            `UPDATE public.bookings
                SET start_otp = LPAD((FLOOR(1000 + RANDOM() * 9000))::INT::TEXT, 4, '0')
              WHERE status = 'confirmed'
                AND (start_otp IS NULL OR start_otp = '')`
          ),
          dbQuery(
            `CREATE TABLE IF NOT EXISTS public.open_job_requests (
               id                   SERIAL PRIMARY KEY,
               customer_id          INTEGER NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
               service_id           INTEGER NOT NULL REFERENCES public.services(id),
               budget_bdt           INTEGER NOT NULL CHECK (budget_bdt > 0),
               description          TEXT NOT NULL,
               address              TEXT NOT NULL,
               area                 TEXT NOT NULL DEFAULT 'Dhaka',
               lat                  DOUBLE PRECISION NOT NULL,
               lng                  DOUBLE PRECISION NOT NULL,
               preferred_date       DATE NOT NULL,
               preferred_time       VARCHAR(16) NOT NULL,
               allow_instant_accept BOOLEAN NOT NULL DEFAULT TRUE,
               status               VARCHAR(20) NOT NULL DEFAULT 'open',
               matched_booking_id   INTEGER REFERENCES public.bookings(id) ON DELETE SET NULL,
               created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
               updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
             )`
          ),
        ])
      )
      .then(() =>
        Promise.all([
          dbQuery(
            `CREATE TABLE IF NOT EXISTS public.open_job_offers (
               id                SERIAL PRIMARY KEY,
               request_id        INTEGER NOT NULL REFERENCES public.open_job_requests(id) ON DELETE CASCADE,
               provider_id       INTEGER NOT NULL REFERENCES public.provider_profiles(id) ON DELETE CASCADE,
               offered_price_bdt INTEGER NOT NULL CHECK (offered_price_bdt > 0),
               eta_minutes       INTEGER NOT NULL DEFAULT 30,
               note              TEXT DEFAULT '',
               status            VARCHAR(20) NOT NULL DEFAULT 'pending',
               created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
               UNIQUE (request_id, provider_id)
             )`
          ),
          dbQuery(
            `CREATE INDEX IF NOT EXISTS idx_open_job_requests_status
               ON public.open_job_requests (status, created_at DESC)`
          ),
        ])
      )
      .then(() =>
        dbQuery(
          `CREATE INDEX IF NOT EXISTS idx_open_job_offers_request_id
             ON public.open_job_offers (request_id)`
        )
      )
      .then(() => undefined)
      .catch((err) => {
        global.__localfixCoreExtPromise = null;
        console.warn('[LocalFix v2] ensureCoreExtensions warning:', err);
      });
  }
  return global.__localfixCoreExtPromise;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  let rollbackFailed = false;
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      rollbackFailed = true;
    }
    throw err;
  } finally {
    client.release(rollbackFailed);
  }
}
