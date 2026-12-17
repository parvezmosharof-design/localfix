-- Additive, idempotent migration for Dual-Mode Open Job Radar:
-- Allows customers to post open budget jobs and receive instant accepts or counter-offers from nearby providers.

CREATE TABLE IF NOT EXISTS public.open_job_requests (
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
  status               VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'matched', 'cancelled')),
  matched_booking_id   INTEGER REFERENCES public.bookings(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.open_job_offers (
  id                SERIAL PRIMARY KEY,
  request_id        INTEGER NOT NULL REFERENCES public.open_job_requests(id) ON DELETE CASCADE,
  provider_id       INTEGER NOT NULL REFERENCES public.provider_profiles(id) ON DELETE CASCADE,
  offered_price_bdt INTEGER NOT NULL CHECK (offered_price_bdt > 0),
  eta_minutes       INTEGER NOT NULL DEFAULT 30,
  note              TEXT DEFAULT '',
  status            VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'withdrawn')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, provider_id)
);

CREATE INDEX IF NOT EXISTS idx_open_job_requests_status
  ON public.open_job_requests (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_open_job_offers_request_id
  ON public.open_job_offers (request_id);

ALTER TABLE public.open_job_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.open_job_offers ENABLE ROW LEVEL SECURITY;
