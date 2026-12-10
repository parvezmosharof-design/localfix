<?php
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';

$allowedNearbyRadii = [5.0, 10.0, 20.0, 50.0];

if (is_post() && post('action') === 'nearby') {
    csrf_check();
    $point = location_coordinates(post('latitude'), post('longitude'));
    $radiusInput = post('radius');
    $radius = is_numeric($radiusInput) ? (float)$radiusInput : 0;
    if (!$point || !in_array($radius, $allowedNearbyRadii, true)) {
        flash('danger', 'Choose a valid location and a radius of 5, 10, 20, or 50 km.');
        redirect('providers.php');
    }

    $_SESSION['provider_nearby_search'] = [
        'latitude' => $point['latitude'],
        'longitude' => $point['longitude'],
        'radius' => $radius,
    ];
    unset($_SESSION['provider_nearby_disabled_for_user']);
    $params = $_GET;
    unset($params['page']);
    $queryString = http_build_query($params);
    redirect('providers.php' . ($queryString !== '' ? '?' . $queryString : ''));
}

if (query('clear_nearby') === '1') {
    unset($_SESSION['provider_nearby_search']);
    $clearingUser = current_user();
    if ($clearingUser && ($clearingUser['role'] ?? '') === 'customer') {
        $_SESSION['provider_nearby_disabled_for_user'] = (int)$clearingUser['id'];
    }
    $params = $_GET;
    unset($params['clear_nearby'], $params['page']);
    $queryString = http_build_query($params);
    redirect('providers.php' . ($queryString !== '' ? '?' . $queryString : ''));
}

$serviceId = (int)query('service', '0');
$q         = query('q');
$area      = query('area');
$minRating = (float)query('min_rating', '0');
$minP      = query('min_price');
$minP      = ($minP !== '' && is_numeric($minP) && (float)$minP >= 0) ? (float)$minP : null;
$maxP      = query('max_price');
$maxP      = ($maxP !== '' && is_numeric($maxP) && (float)$maxP >= 0) ? (float)$maxP : null;
$onlyFavs  = query('favorites') === '1';
$sort      = query('sort', 'rating');

$allowedSorts = [
    'rating'     => 'Highest rated',
    'completed'  => 'Most jobs done',
    'experience' => 'Most experienced',
    'reviews'    => 'Most reviewed',
    'price_asc'  => 'Price: low to high',
    'price_desc' => 'Price: high to low',
    'name'       => 'Name A-Z',
];
$sort = isset($allowedSorts[$sort]) ? $sort : 'rating';

$me         = current_user();
$isCustomer = $me && $me['role'] === 'customer';
$favEnabled = $isCustomer && localfix_table_exists('favorite_providers');
$favoriteMap = [];
if ($favEnabled) {
    $favSt = $pdo->prepare("SELECT provider_id FROM favorite_providers WHERE customer_id = ?");
    $favSt->execute([(int)$me['id']]);
    foreach ($favSt->fetchAll(PDO::FETCH_COLUMN) as $favPid) {
        $favoriteMap[(int)$favPid] = true;
    }
} else {
    $onlyFavs = false;
}

// Only customers can book, so the book button is only offered to them.
$canBook = $isCustomer;
$customerPoint = null;
if ($isCustomer) {
    $customerLocationSt = $pdo->prepare(
        'SELECT latitude, longitude FROM customer_profiles WHERE user_id = ?'
    );
    $customerLocationSt->execute([(int)$me['id']]);
    $customerLocation = $customerLocationSt->fetch();
    if ($customerLocation) {
        $customerPoint = location_coordinates(
            $customerLocation['latitude'],
            $customerLocation['longitude']
        );
    }
}

$service = null;
if ($serviceId > 0) {
    $svcSt = $pdo->prepare("SELECT s.*, c.name AS category_name, c.icon FROM services s
                              JOIN service_categories c ON c.id = s.category_id
                             WHERE s.id = ? AND s.status = 'active'");
    $svcSt->execute([$serviceId]);
    $service = $svcSt->fetch();
    if (!$service) {
        flash('warning', 'That service is no longer available.');
        redirect('services.php');
    }
}

$baseSelect = "SELECT pp.id, pp.bio, pp.experience_years, pp.service_area, pp.city,
                       u.name, u.phone,
                       (SELECT COALESCE(AVG(r.rating),0) FROM reviews r WHERE r.provider_id = pp.id) AS rating,
                       (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = pp.id) AS review_count,
                       (SELECT COUNT(*) FROM bookings b_done WHERE b_done.provider_id = pp.id AND b_done.status = 'completed') AS completed_count,
                       (SELECT COUNT(*) FROM provider_services x WHERE x.provider_id = pp.id) AS service_count,
                       (SELECT MIN(ps_min.price) FROM provider_services ps_min JOIN services s_min ON s_min.id = ps_min.service_id AND s_min.status = 'active' WHERE ps_min.provider_id = pp.id) AS min_service_price";
$fromSql = "FROM provider_profiles pp JOIN users u ON u.id = pp.user_id";

$where  = ["pp.verification_status = 'verified'", "u.status = 'active'", "u.role = 'provider'"];
$params = [];
$join   = '';

$nearbySearch = $_SESSION['provider_nearby_search'] ?? null;
$sessionNearbyPoint = is_array($nearbySearch)
    ? location_coordinates($nearbySearch['latitude'] ?? null, $nearbySearch['longitude'] ?? null)
    : null;
$profileNearbyDisabled = $isCustomer
    && (int)($_SESSION['provider_nearby_disabled_for_user'] ?? 0) === (int)$me['id'];
$nearbyPoint = $sessionNearbyPoint ?: ($profileNearbyDisabled ? null : $customerPoint);
$sessionRadius = isset($nearbySearch['radius']) && is_numeric($nearbySearch['radius'])
    ? (float)$nearbySearch['radius'] : 0;
$nearbyRadius = 0.0;
if ($sessionNearbyPoint) {
    $nearbyRadius = in_array($sessionRadius, $allowedNearbyRadii, true) ? $sessionRadius : 10.0;
} elseif ($nearbyPoint) {
    $nearbyRadius = 10.0;
}
$hasNearbySearch = $nearbyPoint && in_array($nearbyRadius, $allowedNearbyRadii, true);

if ($serviceId > 0) {
    $join  .= ' JOIN provider_services ps ON ps.provider_id = pp.id
                JOIN services s ON s.id = ps.service_id AND s.status = \'active\'';
    $where[] = 'ps.service_id = ?';
    $params[] = $serviceId;
}
if ($q !== '') {
    $like = '%' . like_escape($q) . '%';
    $where[] = '(u.name ILIKE ? OR pp.bio ILIKE ? OR pp.service_area ILIKE ? OR pp.city ILIKE ?)';
    array_push($params, $like, $like, $like, $like);
}
if ($area !== '') {
    $areaLike = '%' . like_escape($area) . '%';
    $where[] = '(pp.city ILIKE ? OR pp.service_area ILIKE ? OR EXISTS (SELECT 1 FROM provider_service_areas psa_f WHERE psa_f.provider_id = pp.id AND psa_f.area_name ILIKE ?))';
    array_push($params, $areaLike, $areaLike, $areaLike);
}
if ($minP !== null || $maxP !== null) {
    if ($serviceId > 0) {
        if ($minP !== null) {
            $where[] = 'ps.price >= ?';
            $params[] = $minP;
        }
        if ($maxP !== null) {
            $where[] = 'ps.price <= ?';
            $params[] = $maxP;
        }
    } else {
        $priceConds = ["ps_p.provider_id = pp.id", "s_p.status = 'active'"];
        if ($minP !== null) {
            $priceConds[] = 'ps_p.price >= ?';
            $params[] = $minP;
        }
        if ($maxP !== null) {
            $priceConds[] = 'ps_p.price <= ?';
            $params[] = $maxP;
        }
        $where[] = 'EXISTS (SELECT 1 FROM provider_services ps_p JOIN services s_p ON s_p.id = ps_p.service_id WHERE ' . implode(' AND ', $priceConds) . ')';
    }
}
if ($minRating > 0) {
    $where[]  = '(SELECT COALESCE(AVG(r.rating),0) FROM reviews r WHERE r.provider_id = pp.id) >= ?';
    $params[] = $minRating;
}
if ($favEnabled && $onlyFavs) {
    $where[]  = 'EXISTS (SELECT 1 FROM favorite_providers fp WHERE fp.provider_id = pp.id AND fp.customer_id = ?)';
    $params[] = (int)$me['id'];
}
$eligibleWhereSql = implode(' AND ', $where);
$eligibleCountSt = $pdo->prepare(
    "SELECT COUNT(*) FROM provider_profiles pp JOIN users u ON u.id = pp.user_id $join WHERE $eligibleWhereSql"
);
$eligibleCountSt->execute($params);
$eligibleProviderCount = (int)$eligibleCountSt->fetchColumn();

$nearbyDiagnostics = null;
if ($hasNearbySearch) {
    $coordinateBounds = static function (string $alias, array $point, float $radius): array {
        $latitudeDelta = $radius / 111.045;
        $minimumLatitude = max(-90.0, $point['latitude'] - $latitudeDelta);
        $maximumLatitude = min(90.0, $point['latitude'] + $latitudeDelta);
        $parts = [
            $alias . '.latitude BETWEEN ? AND ?',
            $alias . '.longitude BETWEEN -180 AND 180',
        ];
        $boundsParams = [$minimumLatitude, $maximumLatitude];

        if ($minimumLatitude > -90.0 && $maximumLatitude < 90.0) {
            $longitudeDelta = $radius / (111.045 * max(cos(deg2rad($point['latitude'])), 0.000001));
            if ($longitudeDelta < 180.0) {
                $minimumLongitude = $point['longitude'] - $longitudeDelta;
                $maximumLongitude = $point['longitude'] + $longitudeDelta;
                if ($minimumLongitude < -180.0) {
                    $parts[1] = '(' . $alias . '.longitude >= ? OR ' . $alias . '.longitude <= ?)';
                    $boundsParams[] = $minimumLongitude + 360.0;
                    $boundsParams[] = $maximumLongitude;
                } elseif ($maximumLongitude > 180.0) {
                    $parts[1] = '(' . $alias . '.longitude >= ? OR ' . $alias . '.longitude <= ?)';
                    $boundsParams[] = $minimumLongitude;
                    $boundsParams[] = $maximumLongitude - 360.0;
                } else {
                    $parts[1] = $alias . '.longitude BETWEEN ? AND ?';
                    $boundsParams[] = $minimumLongitude;
                    $boundsParams[] = $maximumLongitude;
                }
            }
        }

        return ['sql' => ' AND ' . implode(' AND ', $parts), 'params' => $boundsParams];
    };

    $distanceBounds = $coordinateBounds('location_pp', $nearbyPoint, $nearbyRadius);
    $distanceRows = "SELECT location_pp.id AS provider_id,
                            6371 * 2 * ASIN(SQRT(LEAST(CAST(1 AS DOUBLE PRECISION),
                                POW(SIN(RADIANS(location_pp.latitude - origin.search_latitude) / 2), 2) +
                                COS(RADIANS(origin.search_latitude)) * COS(RADIANS(location_pp.latitude)) *
                                POW(SIN(RADIANS(location_pp.longitude - origin.search_longitude) / 2), 2)
                            ))) AS distance_km
                       FROM provider_profiles location_pp
                       CROSS JOIN (SELECT CAST(? AS DOUBLE PRECISION) AS search_latitude, CAST(? AS DOUBLE PRECISION) AS search_longitude) origin
                      WHERE 1 = 1{$distanceBounds['sql']}";
    $join .= " JOIN ($distanceRows) nearby ON nearby.provider_id = pp.id";
    $where[] = 'nearby.distance_km <= ?';
    $nearbyJoinParams = array_merge(
        [$nearbyPoint['latitude'], $nearbyPoint['longitude']],
        $distanceBounds['params']
    );
    $nearbyWhereParams = [$nearbyRadius];
    $nearbyDiagnostics = ['eligible' => $eligibleProviderCount];
} else {
    $nearbyJoinParams = [];
    $nearbyWhereParams = [];
}
$whereSql = implode(' AND ', $where);
$queryParams = array_merge($nearbyJoinParams, $params, $nearbyWhereParams);

$countSt = $pdo->prepare("SELECT COUNT(*) FROM provider_profiles pp JOIN users u ON u.id = pp.user_id $join WHERE $whereSql");
$countSt->execute($queryParams);
$p = paginate((int)$countSt->fetchColumn(), 9);

$orderSql = $hasNearbySearch
    ? 'nearby.distance_km ASC, rating DESC, review_count DESC'
    : [
        'rating'     => 'rating DESC, completed_count DESC, review_count DESC',
        'completed'  => 'completed_count DESC, rating DESC, review_count DESC',
        'experience' => 'experience_years DESC, rating DESC',
        'reviews'    => 'review_count DESC, rating DESC',
        'price_asc'  => ($serviceId > 0 ? 'ps.price' : 'COALESCE(min_service_price, 999999999)') . ' ASC, rating DESC',
        'price_desc' => ($serviceId > 0 ? 'ps.price' : 'COALESCE(min_service_price, 0)') . ' DESC, rating DESC',
        'name'       => 'u.name ASC',
    ][$sort];

$selectSql = $baseSelect;
if ($hasNearbySearch) {
    $selectSql .= ', nearby.distance_km';
}
if ($serviceId > 0) {
    $selectSql .= ', ps.price AS service_price, s.name AS service_name';
}

$st = $pdo->prepare("$selectSql $fromSql $join WHERE $whereSql ORDER BY $orderSql LIMIT {$p['per_page']} OFFSET {$p['offset']}");
$st->execute($queryParams);
$providers = $st->fetchAll();

$nearbyMarkers = [];
if ($hasNearbySearch && $providers) {
    $providerRowsById = [];
    foreach ($providers as $providerRow) {
        $providerRowsById[(int)$providerRow['id']] = $providerRow;
    }
    $providerIds = implode(',', array_map('intval', array_keys($providerRowsById)));
    $mapAreaSt = $pdo->prepare(
        "SELECT area_distances.*
           FROM (
               SELECT psa.provider_id, psa.area_name, psa.latitude, psa.longitude,
                      6371 * 2 * ASIN(SQRT(LEAST(CAST(1 AS DOUBLE PRECISION),
                          POW(SIN(RADIANS(psa.latitude - origin.search_latitude) / 2), 2) +
                          COS(RADIANS(origin.search_latitude)) * COS(RADIANS(psa.latitude)) *
                          POW(SIN(RADIANS(psa.longitude - origin.search_longitude) / 2), 2)
                      ))) AS distance_km
                 FROM provider_service_areas psa
                 CROSS JOIN (SELECT CAST(? AS DOUBLE PRECISION) AS search_latitude, CAST(? AS DOUBLE PRECISION) AS search_longitude) origin
                WHERE psa.provider_id IN ($providerIds)
                  AND psa.latitude BETWEEN -90 AND 90
                  AND psa.longitude BETWEEN -180 AND 180
           ) area_distances
          WHERE area_distances.distance_km <= ?
          ORDER BY area_distances.provider_id, area_distances.distance_km, area_distances.area_name"
    );
    $mapAreaSt->execute([
        $nearbyPoint['latitude'],
        $nearbyPoint['longitude'],
        $nearbyRadius,
    ]);
    $seenMapProviders = [];
    foreach ($mapAreaSt->fetchAll() as $area) {
        $providerId = (int)$area['provider_id'];
        if (isset($seenMapProviders[$providerId])) {
            continue;
        }
        $seenMapProviders[$providerId] = true;
        $providerRow = $providerRowsById[$providerId];
        $nearbyMarkers[] = [
            'provider_id' => $providerId,
            'name' => (string)$providerRow['name'],
            'latitude' => (float)$area['latitude'],
            'longitude' => (float)$area['longitude'],
            'area_name' => (string)$area['area_name'],
            'distance_km' => (float)$area['distance_km'],
            'service_name' => (string)($providerRow['service_name'] ?? ''),
            'rating' => (float)$providerRow['rating'],
            'review_count' => (int)$providerRow['review_count'],
            'profile_url' => base_url('provider.php?id=' . $providerId),
        ];
    }
}

if ($hasNearbySearch && !$providers) {
    if ($eligibleProviderCount === 0) {
        $nearbyDiagnostics['message'] = 'No active, verified provider matches the selected service and other filters.';
    } else {
        $nearbyDiagnostics['message'] = 'No matching providers with saved coordinates are within ' . number_format($nearbyRadius, 0) . ' km. Try a larger radius or clear the location filter.';
    }
}

// In the "all pros" view each card lists its bookable services, so the Book
// link always has both a provider and a service to work with.
$offerings = [];
$providerCategories = [];
if ($serviceId === 0 && $providers) {
    $ids = array_column($providers, 'id');
    $in  = implode(',', array_map('intval', $ids));
    $oSt = $pdo->query(
        "SELECT ps.provider_id, s.id AS service_id, s.name AS service_name, c.name AS category_name, ps.price
           FROM provider_services ps
           JOIN services s ON s.id = ps.service_id
           JOIN service_categories c ON c.id = s.category_id
           JOIN provider_profiles pp ON pp.id = ps.provider_id
           JOIN users pu ON pu.id = pp.user_id
          WHERE ps.provider_id IN ($in) AND s.status = 'active'
            AND pp.verification_status = 'verified' AND pu.status = 'active' AND pu.role = 'provider'
          ORDER BY s.name"
    );
    foreach ($oSt->fetchAll() as $o) {
        $providerId = (int)$o['provider_id'];
        $offerings[$providerId][] = $o;
        if (!in_array($o['category_name'], $providerCategories[$providerId] ?? [], true)) {
            $providerCategories[$providerId][] = $o['category_name'];
        }
    }
}

$page_title = $service ? 'Pros offering ' . $service['name'] : 'Service Providers';
$include_location_map = true;
$breadcrumbs = [
    ['label' => 'Home', 'url' => base_url()],
    ['label' => 'Services', 'url' => base_url('services.php')],
    ['label' => $service ? $service['name'] : 'Providers'],
];
include __DIR__ . '/includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">
      <?php if ($service): ?><?= e($service['icon']) ?> Pros offering <?= e($service['name']) ?>
      <?php else: ?> Verified service providers <?php endif; ?>
    </h1>
    <p class="text-muted-2 mb-0">
      <?= e($p['total']) ?> pro<?= $p['total'] === 1 ? '' : 's' ?>
      <?= $q !== '' ? 'matching “' . e($q) . '”' : '' ?>
      <?= $area !== '' ? 'in ' . e($area) : '' ?>
      <?= $onlyFavs ? '· saved favorites' : '' ?>
      · all identity-checked by our team
    </p>
  </div>
  <div class="d-flex gap-2 flex-wrap">
    <?php if ($favEnabled): ?>
      <a class="btn btn-sm <?= $onlyFavs ? 'btn-danger' : 'btn-outline-danger' ?>"
         href="<?= e(base_url(url_with(['favorites' => $onlyFavs ? '' : '1', 'page' => '']))) ?>">
        <?= $onlyFavs ? '♥ Showing saved pros' : '♡ Saved pros (' . count($favoriteMap) . ')' ?>
      </a>
    <?php endif; ?>
    <a class="btn btn-outline-secondary btn-sm" href="<?= e(base_url($service ? 'providers.php' : 'services.php')) ?>">
      <?= $service ? 'All providers' : 'Browse services' ?>
    </a>
  </div>
</div>

<?php $currentReturnUrl = ltrim(url_with([]), '/'); ?>
<form method="get" action="<?= e(base_url('providers.php')) ?>" class="filter-bar mb-4">
  <?php if ($service): ?>
    <input type="hidden" name="service" value="<?= (int)$service['id'] ?>">
  <?php endif; ?>
  <?php if ($onlyFavs): ?>
    <input type="hidden" name="favorites" value="1">
  <?php endif; ?>
  <div class="row g-2 align-items-end">
    <div class="col-12 col-md-6 col-lg-3">
      <label class="form-label" for="q">Search</label>
      <input id="q" name="q" class="form-control" value="<?= e($q) ?>" placeholder="Name, skill or keyword">
    </div>
    <div class="col-6 col-md-3 col-lg-2">
      <label class="form-label" for="area">Area / City</label>
      <input id="area" name="area" class="form-control" value="<?= e($area) ?>" placeholder="e.g. Dhanmondi">
    </div>
    <div class="col-6 col-md-3 col-lg-2">
      <label class="form-label" for="min_rating">Min rating</label>
      <select id="min_rating" name="min_rating" class="form-select" data-auto-submit>
        <option value="0">Any rating</option>
        <?php foreach ([3 => '3★ and above', 4 => '4★ and above', 4.5 => '4.5★ and above'] as $v => $label): ?>
          <option value="<?= e((string)$v) ?>"<?= $minRating === (float)$v ? ' selected' : '' ?>><?= e($label) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-6 col-md-4 col-lg-2">
      <label class="form-label" for="min_price">Price range (৳)</label>
      <div class="input-group">
        <input id="min_price" name="min_price" type="number" min="0" step="100" class="form-control"
               value="<?= $minP !== null ? e((string)(int)$minP) : '' ?>" placeholder="Min" aria-label="Minimum price">
        <input id="max_price" name="max_price" type="number" min="0" step="100" class="form-control"
               value="<?= $maxP !== null ? e((string)(int)$maxP) : '' ?>" placeholder="Max" aria-label="Maximum price">
      </div>
    </div>
    <div class="col-6 col-md-4 col-lg-2">
      <label class="form-label" for="sort">Sort by</label>
      <select id="sort" name="sort" class="form-select" data-auto-submit>
        <?php foreach ($allowedSorts as $k => $label): ?>
          <option value="<?= e($k) ?>"<?= $sort === $k ? ' selected' : '' ?>><?= e($label) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-12 col-md-4 col-lg-1 d-flex gap-2">
      <button class="btn btn-primary flex-grow-1" type="submit">Go</button>
      <?php if ($q !== '' || $area !== '' || $minRating > 0 || $minP !== null || $maxP !== null || $onlyFavs): ?>
        <a class="btn btn-outline-secondary" href="<?= e(base_url($service ? 'providers.php?service=' . (int)$service['id'] : 'providers.php')) ?>" title="Reset filters">✕</a>
      <?php endif; ?>
    </div>
  </div>
</form>

<div class="card p-3 p-lg-4 mb-4" data-location-map data-map-mode="nearby"
     data-tile-url="<?= e(location_tile_url()) ?>"
     data-initial-lat="<?= e((string)($nearbyPoint['latitude'] ?? '23.8103')) ?>"
     data-initial-lng="<?= e((string)($nearbyPoint['longitude'] ?? '90.4125')) ?>"
     data-has-search-point="<?= $nearbyPoint ? 'true' : 'false' ?>"
     data-provider-markers="<?= e(json_encode($nearbyMarkers, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) ?>">
  <h2 class="h6 fw-semibold mb-1">Find verified providers nearby</h2>
  <p class="form-hint">Search in English or Bangla, select a result, or click the map. Your search coordinates stay private. Provider pins show approximate, provider-selected service areas.</p>
  <div data-location-search data-endpoint="<?= e(base_url('location_search.php')) ?>" class="d-flex flex-wrap gap-2 mb-2">
    <?= csrf_field() ?>
    <input name="query" class="form-control flex-grow-1" maxlength="200" autocomplete="off" lang="bn"
           placeholder="Search an area (e.g. Dhanmondi or ধানমন্ডি)">
    <button class="btn btn-outline-primary" type="button" data-search-location>Search area</button>
  </div>
  <div class="location-map-results d-grid gap-1 mb-2" data-location-results></div>
  <div class="location-map"><div data-map-canvas></div></div>
  <div class="map-legend d-flex flex-wrap gap-3 small mt-2" aria-label="Map legend">
    <span><i class="map-legend-dot map-legend-customer"></i>Your search location</span>
    <span><i class="map-legend-dot map-legend-provider"></i>Verified provider service area</span>
    <span><i class="map-legend-dot map-legend-selected"></i>Selected provider</span>
  </div>
  <div class="d-flex flex-wrap gap-2 mt-2">
    <button class="btn btn-sm btn-outline-secondary" type="button" data-current-location>Use my current location</button>
    <span class="small text-muted-2 align-self-center" data-map-status aria-live="polite"></span>
  </div>
  <form method="post" action="<?= e(base_url('providers.php' . ($serviceId > 0 ? '?service=' . $serviceId : ''))) ?>"
        data-nearby-form class="row g-2 align-items-end mt-2">
    <?= csrf_field() ?>
    <input type="hidden" name="action" value="nearby">
    <input type="hidden" name="latitude" value="<?= e((string)($nearbyPoint['latitude'] ?? '')) ?>" data-map-latitude>
    <input type="hidden" name="longitude" value="<?= e((string)($nearbyPoint['longitude'] ?? '')) ?>" data-map-longitude>
    <div class="col-auto">
      <label class="form-label" for="nearby-radius">Within</label>
      <select class="form-select" id="nearby-radius" name="radius">
        <?php foreach ([5, 10, 20, 50] as $radiusOption): ?>
          <option value="<?= $radiusOption ?>"<?= $nearbyRadius === (float)$radiusOption ? ' selected' : ($nearbyRadius === 0.0 && $radiusOption === 10 ? ' selected' : '') ?>>
            <?= $radiusOption ?> km
          </option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-auto">
      <button class="btn btn-primary" type="submit">Find nearby providers</button>
    </div>
    <?php if ($nearbyPoint && $nearbyRadius >= 1 && $nearbyRadius <= 50): ?>
      <?php $clearParams = $_GET; $clearParams['clear_nearby'] = '1'; unset($clearParams['page']); ?>
      <div class="col-auto">
        <a class="btn btn-outline-secondary" href="<?= e(base_url('providers.php?' . http_build_query($clearParams))) ?>">Clear nearby filter</a>
      </div>
      <div class="col-12 small text-muted-2">Showing providers within <?= e((string)$nearbyRadius) ?> km.</div>
    <?php endif; ?>
  </form>
</div>

<?php if (!$providers): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon"><?= $onlyFavs ? '♡' : '🔎' ?></div>
      <h5><?= $onlyFavs ? 'No saved providers match those filters' : ($hasNearbySearch ? 'No nearby providers found' : 'No providers match those filters') ?></h5>
      <p>
        <?php if ($hasNearbySearch && $nearbyDiagnostics): ?>
          <?= e($nearbyDiagnostics['message']) ?>
        <?php elseif ($onlyFavs): ?>
          Save favorite providers from any profile or directory card to quickly re-book trusted pros later.
        <?php elseif ($service && $area !== ''): ?>
          No verified provider currently offers <?= e($service['name']) ?> in “<?= e($area) ?>”. Try clearing the area filter.
        <?php elseif ($service): ?>
          No verified pro currently matches <?= e($service['name']) ?> within your filters. Try adjusting price or rating filters.
        <?php else: ?>
          Try clearing your area, budget, or minimum rating filter to see all verified professionals.
        <?php endif; ?>
      </p>
      <?php if ($hasNearbySearch): ?>
        <div class="d-flex flex-wrap justify-content-center gap-2">
          <?php if ($nearbyRadius < 50): ?>
            <form method="post" action="<?= e(base_url('providers.php' . ($serviceId > 0 ? '?service=' . $serviceId : ''))) ?>">
              <?= csrf_field() ?>
              <input type="hidden" name="action" value="nearby">
              <input type="hidden" name="latitude" value="<?= e((string)$nearbyPoint['latitude']) ?>">
              <input type="hidden" name="longitude" value="<?= e((string)$nearbyPoint['longitude']) ?>">
              <input type="hidden" name="radius" value="50">
              <button class="btn btn-primary" type="submit">Search within 50 km</button>
            </form>
          <?php endif; ?>
          <?php $clearParams = $_GET; $clearParams['clear_nearby'] = '1'; unset($clearParams['page']); ?>
          <a class="btn btn-outline-secondary" href="<?= e(base_url('providers.php?' . http_build_query($clearParams))) ?>">Clear location filter</a>
        </div>
      <?php else: ?>
        <a class="btn btn-primary" href="<?= e(base_url('providers.php')) ?>">Show all providers</a>
      <?php endif; ?>
    </div>
  </div>
<?php else: ?>
  <div class="row g-3">
    <?php foreach ($providers as $pr): ?>
      <?php $isFav = !empty($favoriteMap[(int)$pr['id']]); ?>
      <div class="col-md-6 col-lg-4">
        <div class="card card-hover h-100 p-4 d-flex flex-column"
             <?= $hasNearbySearch ? 'data-provider-card="' . (int)$pr['id'] . '" tabindex="0"' : '' ?>>
          <div class="d-flex gap-3 align-items-start">
            <?= avatar($pr['name'], 'lg') ?>
            <div class="flex-grow-1 min-w-0">
              <div class="d-flex align-items-center justify-content-between gap-2">
                <h2 class="h6 fw-semibold mb-1 text-truncate"><?= e($pr['name']) ?></h2>
                <?php if ($favEnabled): ?>
                  <form method="post" action="<?= e(base_url('favorite_provider.php')) ?>" data-favorite-form class="flex-shrink-0">
                    <?= csrf_field() ?>
                    <input type="hidden" name="provider_id" value="<?= (int)$pr['id'] ?>">
                    <input type="hidden" name="return_to" value="<?= e($currentReturnUrl) ?>">
                    <button type="submit"
                            class="btn btn-sm btn-outline-secondary py-0 px-2 lf-fav-btn<?= $isFav ? ' is-saved' : '' ?>"
                            data-favorite-btn="<?= (int)$pr['id'] ?>"
                            data-saved-label="Saved"
                            data-unsaved-label="Save"
                            aria-pressed="<?= $isFav ? 'true' : 'false' ?>"
                            title="<?= $isFav ? 'Remove from saved providers' : 'Save provider' ?>">
                      <span data-fav-icon aria-hidden="true"><?= $isFav ? '♥' : '♡' ?></span>
                      <span data-fav-label class="small"><?= $isFav ? 'Saved' : 'Save' ?></span>
                    </button>
                  </form>
                <?php endif; ?>
              </div>
              <div class="mb-1"><?= rating_summary($pr['rating'], (int)$pr['review_count']) ?></div>
              <?php if ($service): ?>
                <span class="badge badge-soft"><?= e($service['category_name']) ?></span>
              <?php elseif (!empty($providerCategories[(int)$pr['id']])): ?>
                <div class="d-flex flex-wrap gap-1 mt-1">
                  <?php foreach (array_slice($providerCategories[(int)$pr['id']], 0, 2) as $categoryName): ?>
                    <span class="badge badge-soft"><?= e($categoryName) ?></span>
                  <?php endforeach; ?>
                </div>
              <?php endif; ?>
              <div class="small text-muted-2">
                <?= (int)$pr['experience_years'] ?> yrs exp · <?= (int)$pr['completed_count'] ?> jobs done
              </div>
              <?php if (isset($pr['distance_km'])): ?>
                <span class="badge bg-primary-subtle text-primary-emphasis mt-1">
                  <?= e(number_format((float)$pr['distance_km'], 1)) ?> km away
                </span>
              <?php endif; ?>
            </div>
            <?php if ($service && isset($pr['service_price'])): ?>
              <div class="text-end">
                <div class="small text-muted-2">from</div>
                <div class="fw-bold text-brand"><?= e(money($pr['service_price'])) ?></div>
              </div>
            <?php elseif ($pr['min_service_price'] !== null): ?>
              <div class="text-end">
                <div class="small text-muted-2">from</div>
                <div class="fw-bold text-brand"><?= e(money_short($pr['min_service_price'])) ?></div>
              </div>
            <?php endif; ?>
          </div>

          <?php if ($pr['bio']): ?>
            <p class="small text-muted-2 mt-3 mb-2"><?= e(excerpt($pr['bio'], 120)) ?></p>
          <?php endif; ?>

          <div class="d-flex flex-wrap gap-2 small text-muted-2 mb-3">
            <?php if (!empty($pr['city'])): ?><span>🏙️ <?= e($pr['city']) ?></span><?php endif; ?>
            <?php if ($pr['service_area']): ?><span>📍 <?= e($pr['service_area']) ?></span><?php endif; ?>
            <span>🛠️ <?= (int)$pr['service_count'] ?> service<?= (int)$pr['service_count'] === 1 ? '' : 's' ?></span>
          </div>

          <?php if (!$service && !empty($offerings[(int)$pr['id']])): ?>
            <div class="mb-3">
              <div class="form-section-title mb-2">Can help with</div>
              <div class="d-flex flex-wrap gap-1">
                <?php foreach (array_slice($offerings[(int)$pr['id']], 0, 4) as $o): ?>
                  <span class="badge bg-light text-muted border fw-normal">
                    <?= e($o['service_name']) ?> · <?= e(money_short($o['price'])) ?>
                  </span>
                <?php endforeach; ?>
                <?php if (count($offerings[(int)$pr['id']]) > 4): ?>
                  <a class="badge bg-light text-muted border fw-normal text-decoration-none"
                     href="<?= e(base_url('provider.php?id=' . $pr['id'])) ?>">
                    +<?= count($offerings[(int)$pr['id']]) - 4 ?> more
                  </a>
                <?php endif; ?>
              </div>
            </div>
          <?php endif; ?>

          <div class="mt-auto d-grid gap-2">
            <?php if ($service && $canBook): ?>
              <a class="btn btn-primary"
                 href="<?= e(base_url('book.php?provider=' . $pr['id'] . '&service=' . $service['id'])) ?>">
                Book <?= e($service['name']) ?> · <?= e(money($pr['service_price'])) ?>
              </a>
            <?php elseif ($service && !$canBook): ?>
              <a class="btn btn-outline-primary"
                 href="<?= e(base_url('login.php?' . http_build_query(['return' => 'book.php?provider=' . (int)$pr['id'] . '&service=' . (int)$service['id']]))) ?>">Sign in to book</a>
            <?php endif; ?>

            <a class="btn btn-outline-secondary<?= $service ? ' btn-sm' : '' ?>"
               href="<?= e(base_url('provider.php?id=' . $pr['id'])) ?>">View full profile</a>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>

  <?= render_pagination($p, 'providers.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/includes/footer.php'; ?>
