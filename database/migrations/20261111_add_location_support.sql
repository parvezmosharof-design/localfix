-- LocalFix location support migration. Additive and safe to apply more than once.
-- Run against the existing localfix database; never re-import localfix.sql.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS latitude DECIMAL(10,7) NULL AFTER address,
  ADD COLUMN IF NOT EXISTS longitude DECIMAL(10,7) NULL AFTER latitude;

ALTER TABLE customer_profiles
  ADD COLUMN IF NOT EXISTS latitude DECIMAL(10,7) NULL AFTER city,
  ADD COLUMN IF NOT EXISTS longitude DECIMAL(10,7) NULL AFTER latitude;

CREATE TABLE IF NOT EXISTS provider_service_areas (
  provider_id INT NOT NULL,
  area_name VARCHAR(120) NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (provider_id, area_name),
  KEY idx_provider_area_coordinates (latitude, longitude),
  CONSTRAINT fk_provider_area_profile FOREIGN KEY (provider_id)
    REFERENCES provider_profiles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS location_geocode_cache (
  cache_key CHAR(64) NOT NULL PRIMARY KEY,
  response_json MEDIUMTEXT NOT NULL,
  expires_at DATETIME NOT NULL,
  KEY idx_location_cache_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS location_api_state (
  id TINYINT NOT NULL PRIMARY KEY,
  last_request_at DATETIME(6) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO location_api_state (id, last_request_at) VALUES (1, NULL);
