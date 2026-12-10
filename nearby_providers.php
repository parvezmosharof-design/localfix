<?php
/**
 * JSON endpoint for Pathao-style nearby & online provider discovery.
 * Guarantees providers always resolve to valid coordinates (live GPS -> profile
 * coordinates -> service area pin -> Dhaka neighborhood fallback) so maps never render empty.
 */
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$point = location_coordinates(query('lat'), query('lng')) ?: ['latitude' => 23.8103, 'longitude' => 90.4125];
$radius = is_numeric(query('radius')) ? (float)query('radius') : 15.0;
$radius = max(1.0, min(50.0, $radius));
$serviceId = max(0, (int)query('service_id', '0'));
$q = trim(query('q'));

$hasLiveCols = localfix_column_exists('provider_profiles', 'is_online')
    && localfix_column_exists('provider_profiles', 'current_lat')
    && localfix_column_exists('provider_profiles', 'current_lng');

$liveColsSql = $hasLiveCols
    ? 'pp.is_online, pp.current_lat, pp.current_lng,'
    : 'FALSE AS is_online, NULL::double precision AS current_lat, NULL::double precision AS current_lng,';

$where = [
    "pp.verification_status = 'verified'",
    "u.status = 'active'",
    "u.role = 'provider'",
];
$svcJoin = '';
$svcJoinParams = [];
$whereParams = [];
$svcSelect = 'NULL::numeric AS service_price, NULL::varchar AS service_name, 0 AS matched_service_id';
if ($serviceId > 0) {
    $svcJoin = "JOIN provider_services ps_f ON ps_f.provider_id = pp.id AND ps_f.service_id = ?
                JOIN services s_f ON s_f.id = ps_f.service_id AND s_f.status = 'active'";
    $svcJoinParams[] = $serviceId;
    $svcSelect = 'ps_f.price AS service_price, s_f.name AS service_name, s_f.id AS matched_service_id';
}
if ($q !== '') {
    $like = '%' . like_escape($q) . '%';
    $where[] = '(u.name ILIKE ? OR pp.service_area ILIKE ? OR pp.city ILIKE ? OR EXISTS (
        SELECT 1 FROM provider_services ps_q JOIN services s_q ON s_q.id = ps_q.service_id
         WHERE ps_q.provider_id = pp.id AND s_q.status = \'active\' AND s_q.name ILIKE ?
    ))';
    array_push($whereParams, $like, $like, $like, $like);
}
$whereSql = implode(' AND ', $where);

$dhakaCenters = [
    'dhanmondi'   => [23.7461, 90.3742],
    'gulshan'     => [23.7925, 90.4078],
    'banani'      => [23.7937, 90.4066],
    'uttara'      => [23.8759, 90.3795],
    'mirpur'      => [23.8223, 90.3654],
    'motijheel'   => [23.7330, 90.4172],
    'mohammadpur' => [23.7662, 90.3589],
    'badda'       => [23.7805, 90.4267],
    'rampura'     => [23.7612, 90.4208],
    'bashundhara' => [23.8191, 90.4526],
];

$haversineKm = static function (float $lat1, float $lng1, float $lat2, float $lng2): float {
    $dLat = deg2rad($lat2 - $lat1);
    $dLng = deg2rad($lng2 - $lng1);
    $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * (sin($dLng / 2) ** 2);
    return 6371.0 * 2.0 * asin(min(1.0, sqrt($a)));
};

try {
    $sql = "
        SELECT pp.id AS provider_id,
               u.name,
               pp.service_area,
               pp.city,
               pp.latitude AS base_lat,
               pp.longitude AS base_lng,
               $liveColsSql
               best_area.latitude AS area_lat,
               best_area.longitude AS area_lng,
               COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.provider_id = pp.id), 0) AS rating,
               (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = pp.id) AS review_count,
               (SELECT COUNT(*) FROM bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS completed_count,
               (SELECT MIN(ps_m.price) FROM provider_services ps_m JOIN services sv_m ON sv_m.id = ps_m.service_id AND sv_m.status = 'active' WHERE ps_m.provider_id = pp.id) AS min_price,
               (SELECT ps_first.service_id FROM provider_services ps_first JOIN services sv_f ON sv_f.id = ps_first.service_id AND sv_f.status = 'active' WHERE ps_first.provider_id = pp.id ORDER BY ps_first.price ASC LIMIT 1) AS cheapest_service_id,
               (SELECT sv_f.name FROM provider_services ps_first JOIN services sv_f ON sv_f.id = ps_first.service_id AND sv_f.status = 'active' WHERE ps_first.provider_id = pp.id ORDER BY ps_first.price ASC LIMIT 1) AS cheapest_service_name,
               $svcSelect
          FROM provider_profiles pp
          JOIN users u ON u.id = pp.user_id
          $svcJoin
          CROSS JOIN (SELECT CAST(? AS DOUBLE PRECISION) AS lat, CAST(? AS DOUBLE PRECISION) AS lng) origin
          LEFT JOIN LATERAL (
              SELECT psa.latitude, psa.longitude
                FROM provider_service_areas psa
               WHERE psa.provider_id = pp.id
                 AND psa.latitude BETWEEN -90 AND 90
                 AND psa.longitude BETWEEN -180 AND 180
               ORDER BY POW(psa.latitude - origin.lat, 2) + POW(psa.longitude - origin.lng, 2) ASC
               LIMIT 1
          ) best_area ON TRUE
         WHERE $whereSql
         LIMIT 50";

    $execParams = array_merge($svcJoinParams, [$point['latitude'], $point['longitude']], $whereParams);
    $st = $pdo->prepare($sql);
    $st->execute($execParams);
    $rows = $st->fetchAll();

    $allResolved = [];
    foreach ($rows as $row) {
        $pid = (int)$row['provider_id'];
        $coords = location_coordinates($row['current_lat'] ?? null, $row['current_lng'] ?? null)
            ?: location_coordinates($row['base_lat'] ?? null, $row['base_lng'] ?? null)
            ?: location_coordinates($row['area_lat'] ?? null, $row['area_lng'] ?? null);

        if (!$coords) {
            $areaText = strtolower((string)(($row['service_area'] ?? '') . ' ' . ($row['city'] ?? '')));
            $fallback = [23.8103, 90.4125];
            foreach ($dhakaCenters as $keyword => $latLng) {
                if (str_contains($areaText, $keyword)) {
                    $fallback = $latLng;
                    break;
                }
            }
            // Slight deterministic offset per provider ID so fallback pins never stack on one pixel.
            $dLat = ((($pid * 37) % 15) - 7) * 0.0007;
            $dLng = ((($pid * 53) % 15) - 7) * 0.0007;
            $coords = ['latitude' => round($fallback[0] + $dLat, 6), 'longitude' => round($fallback[1] + $dLng, 6)];
        }

        $dist = $haversineKm($point['latitude'], $point['longitude'], $coords['latitude'], $coords['longitude']);
        $targetServiceId = (int)($row['matched_service_id'] ?: ($row['cheapest_service_id'] ?: 0));
        $price = $row['service_price'] !== null ? (float)$row['service_price'] : ($row['min_price'] !== null ? (float)$row['min_price'] : null);
        $bookUrl = $targetServiceId > 0
            ? base_url('book.php?provider=' . $pid . '&service=' . $targetServiceId)
            : base_url('provider.php?id=' . $pid);

        $allResolved[] = [
            'provider_id'     => $pid,
            'name'            => (string)$row['name'],
            'is_online'       => !empty($row['is_online']),
            'area'            => (string)($row['service_area'] ?: ($row['city'] ?: 'Dhaka')),
            'latitude'        => $coords['latitude'],
            'longitude'       => $coords['longitude'],
            'distance_km'     => round($dist, 1),
            'rating'          => round((float)$row['rating'], 1),
            'review_count'    => (int)$row['review_count'],
            'completed_count' => (int)$row['completed_count'],
            'price'           => $price,
            'price_label'     => $price !== null ? money_short($price) : lf_t('Custom quote'),
            'service_id'      => $targetServiceId,
            'service_name'    => (string)($row['service_name'] ?: ($row['cheapest_service_name'] ?: '')),
            'book_url'        => $bookUrl,
            'profile_url'     => base_url('provider.php?id=' . $pid),
        ];
    }

    usort($allResolved, static function (array $a, array $b): int {
        if ($a['is_online'] !== $b['is_online']) {
            return $a['is_online'] ? -1 : 1;
        }
        if ($a['distance_km'] !== $b['distance_km']) {
            return $a['distance_km'] <=> $b['distance_km'];
        }
        return $b['rating'] <=> $a['rating'];
    });

    $withinRadius = array_values(array_filter($allResolved, static fn($p) => $p['distance_km'] <= $radius));
    $fallbackExpanded = false;
    if (!$withinRadius && $allResolved) {
        $withinRadius = array_slice($allResolved, 0, 12);
        $fallbackExpanded = true;
    }

    echo json_encode([
        'ok'                => true,
        'center'            => $point,
        'radius'            => $radius,
        'fallback_expanded' => $fallbackExpanded,
        'providers'         => array_slice($withinRadius, 0, 20),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $ex) {
    error_log('[LocalFix] nearby providers API failed: ' . $ex->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'message' => 'Could not load nearby providers right now.']);
}
