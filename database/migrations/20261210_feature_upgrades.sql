-- =====================================================================
-- LocalFix Feature Upgrades Migration (Supabase PostgreSQL 15+)
-- Idempotent and safe to run multiple times without touching existing data.
--
-- Adds:
--   1. public.favorite_providers (customer saved/favorite pros)
--   2. public.bookings lifecycle timestamps (accepted_at, started_at, cancelled_at)
-- =====================================================================

SET search_path TO public;

CREATE TABLE IF NOT EXISTS public.favorite_providers (
  customer_id INTEGER     NOT NULL,
  provider_id INTEGER     NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id, provider_id),
  CONSTRAINT fk_fav_customer FOREIGN KEY (customer_id) REFERENCES public.users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_provider FOREIGN KEY (provider_id) REFERENCES public.provider_profiles(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_fav_providers_customer ON public.favorite_providers (customer_id, created_at DESC);

ALTER TABLE public.favorite_providers ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS accepted_at  TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS started_at   TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ NULL;
