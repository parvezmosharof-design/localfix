-- Additive, idempotent migration for LocalFix Feature Update 1:
-- Adds profile avatar support on public.users and guarantees live location columns exist.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS avatar_url TEXT NULL;

ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS current_lat DOUBLE PRECISION NULL,
  ADD COLUMN IF NOT EXISTS current_lng DOUBLE PRECISION NULL,
  ADD COLUMN IF NOT EXISTS location_updated_at TIMESTAMPTZ NULL;
