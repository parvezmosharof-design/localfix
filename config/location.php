<?php
/**
 * Location validation and public-map helpers.
 */

function location_coordinates($latitude, $longitude): ?array {
    if (!is_numeric($latitude) || !is_numeric($longitude)) {
        return null;
    }

    $lat = (float)$latitude;
    $lng = (float)$longitude;
    if (!is_finite($lat) || !is_finite($lng) || $lat < -90 || $lat > 90 || $lng < -180 || $lng > 180) {
        return null;
    }

    return ['latitude' => $lat, 'longitude' => $lng];
}

function location_tile_url(): string {
    $configured = getenv('LOCALFIX_OSM_TILE_URL');
    if ($configured === false || trim($configured) === '') {
        return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    }

    $configured = trim($configured);
    if (strpos($configured, 'https://') !== 0 || preg_match('/[\s<>]/', $configured)) {
        error_log('[LocalFix] Ignoring invalid LOCALFIX_OSM_TILE_URL.');
        return 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    }
    return $configured;
}

function openstreetmap_directions_url(float $latitude, float $longitude): string {
    return 'https://www.openstreetmap.org/directions?to=' . rawurlencode($latitude . ',' . $longitude);
}

function google_directions_url(float $latitude, float $longitude): string {
    return 'https://www.google.com/maps/dir/?api=1&destination=' . rawurlencode($latitude . ',' . $longitude);
}

function render_location_map(float $latitude, float $longitude, string $label = 'Booking location'): string {
    $mapId = 'booking-map-' . bin2hex(random_bytes(5));
    $attributes = 'id="' . e($mapId) . '" class="location-map" data-location-map data-map-mode="readonly"'
        . ' data-initial-lat="' . e((string)$latitude) . '" data-initial-lng="' . e((string)$longitude) . '"'
        . ' data-tile-url="' . e(location_tile_url()) . '"'
        . ' data-map-label="' . e($label) . '"';

    return '<div ' . $attributes . '><div data-map-canvas></div></div>'
        . '<div class="d-flex flex-wrap gap-2 mt-2">'
        . '<a class="btn btn-sm btn-outline-secondary" target="_blank" rel="noopener noreferrer" href="'
        . e(openstreetmap_directions_url($latitude, $longitude)) . '">Open in OpenStreetMap</a>'
        . '<a class="btn btn-sm btn-outline-secondary" target="_blank" rel="noopener noreferrer" href="'
        . e(google_directions_url($latitude, $longitude)) . '">Open directions in Google Maps</a>'
        . '</div>';
}
