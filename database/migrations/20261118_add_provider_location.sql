-- Add provider signup location fields for address display and radius searches.
-- Safe to run again; existing provider records remain unchanged.

ALTER TABLE provider_profiles
  ADD COLUMN IF NOT EXISTS address TEXT NULL AFTER service_area,
  ADD COLUMN IF NOT EXISTS city VARCHAR(100) NULL AFTER address,
  ADD COLUMN IF NOT EXISTS latitude DECIMAL(10,7) NULL AFTER city,
  ADD COLUMN IF NOT EXISTS longitude DECIMAL(10,7) NULL AFTER latitude,
  ADD INDEX IF NOT EXISTS idx_provider_coordinates (latitude, longitude);
