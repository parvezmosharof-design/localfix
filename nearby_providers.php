<?php
/**
 * JSON endpoint for Pathao-style nearby & online provider discovery.
 * Combines live provider coordinates (when available), profile coordinates,
 * and saved service area coordinates using Haversine distance in km.
 */
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$point = location_coordinates(query('lat'), query('lng'));
if (!$point) {
    http_response_code(422);
    echo json_encode(['ok' => false, 'message' => 'Provide valid latitude and longitude coordinates.']);
    exit;
}

$radius = is_numeric(query('radius')) ? (float)query('radius') : 15.0;
$radius = max(1.0, min(50.0, $radius));
$serviceId = max(0, (int)query('service_id', '0'));
$q = trim(query('q'));

$hasLiveCols = localfix_column_exists('provider_profiles', 'is_online')
    && localfix_column_exists('provider_profiles', 'current_lat')
    && localfix_column_exists('provider_profiles', 'current_lng');

$liveOnlineExpr = $hasLiveCols ? 'pp.is_online' : 'FALSE';
$latExpr = $hasLiveCols
    ? 'COALESCE(CASE WHEN pp.is_online AND pp.current_lat IS NOT NULL AND pp.current_lng IS NOT NULL THEN pp.current_lat ELSE NULL END, pp.latitude, best_area.latitude)'
    : 'COALESCE(pp.latitude, best_area.latitude)';
$lngExpr = $hasLiveCols
    ? 'COALESCE(CASE WHEN pp.is_online AND pp.current_lat IS NOT NULL AND pp.current_lng IS NOT NULL THEN pp.current_lng ELSE NULL END, pp.longitude, best_area.longitude)'
    : 'COALESCE(pp.longitude, best_area.longitude)';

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

try {
    $sql = "
        SELECT sub.*
          FROM (
              SELECT pp.id AS provider_id,
                     u.name,
                     pp.service_area,
                     pp.city,
                     $liveOnlineExpr AS is_online,
                     $latExpr AS eff_lat,
                     $lngExpr AS eff_lng,
                     COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.provider_id = pp.id), 0) AS rating,
                     (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = pp.id) AS review_count,
                     (SELECT COUNT(*) FROM bookings b WHERE b.provider_id = pp.id AND b.status = 'completed') AS completed_count,
                     (SELECT MIN(ps_m.price) FROM provider_services ps_m JOIN services sv_m ON sv_m.id = ps_m.service_id AND sv_m.status = 'active' WHERE ps_m.provider_id = pp.id) AS min_price,
                     (SELECT ps_first.service_id FROM provider_services ps_first JOIN services sv_f ON sv_f.id = ps_first.service_id AND sv_f.status = 'active' WHERE ps_first.provider_id = pp.id ORDER BY ps_first.price ASC LIMIT 1) AS cheapest_service_id,
                     (SELECT sv_f.name FROM provider_services ps_first JOIN services sv_f ON sv_f.id = ps_first.service_id AND sv_f.status = 'active' WHERE ps_first.provider_id = pp.id ORDER BY ps_first.price ASC LIMIT 1) AS cheapest_service_name,
                     $svcSelect,
                     6371 * 2 * ASIN(SQRT(LEAST(CAST(1 AS DOUBLE PRECISION),
                         POW(SIN(RADIANS(($latExpr) - origin.lat) / 2), 2) +
                         COS(RADIANS(origin.lat)) * COS(RADIANS($latExpr)) *
                         POW(SIN(RADIANS(($lngExpr) - origin.lng) / 2), 2)
                     ))) AS distance_km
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
                 AND ($latExpr) BETWEEN -90 AND 90
                 AND ($lngExpr) BETWEEN -180 AND 180
          ) sub
         WHERE sub.distance_km <= ?
         ORDER BY sub.is_online DESC, sub.distance_km ASC, sub.rating DESC
         LIMIT 20";

    $execParams = array_merge($svcJoinParams, [$point['latitude'], $point['longitude']], $whereParams, [$radius]);

    $st = $pdo->prepare($sql);
    $st->execute($execParams);
    $rows = $st->fetchAll();

    $providers = [];
    foreach ($rows as $row) {
        $pid = (int)$row['provider_id'];
        $targetServiceId = (int)($row['matched_service_id'] ?: ($row['cheapest_service_id'] ?: 0));
        $price = $row['service_price'] !== null ? (float)$row['service_price'] : ($row['min_price'] !== null ? (float)$row['min_price'] : null);
        $bookUrl = $targetServiceId > 0
            ? base_url('book.php?provider=' . $pid . '&service=' . $targetServiceId)
            : base_url('provider.php?id=' . $pid);

        $providers[] = [
            'provider_id'     => $pid,
            'name'            => (string)$row['name'],
            'is_online'       => !empty($row['is_online']),
            'area'            => (string)($row['service_area'] ?: ($row['city'] ?: 'Dhaka')),
            'latitude'        => (float)$row['eff_lat'],
            'longitude'       => (float)$row['eff_lng'],
            'distance_km'     => round((float)$row['distance_km'], 1),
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

    echo json_encode([
        'ok'        => true,
        'center'    => $point,
        'radius'    => $radius,
        'providers' => $providers,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $ex) {
    error_log('[LocalFix] nearby providers API failed: ' . $ex->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'message' => 'Could not load nearby providers right now.']);
}
