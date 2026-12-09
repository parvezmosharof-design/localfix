<?php
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$respond = static function (int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
};

if (!is_post()) {
    $respond(405, ['error' => 'Submit an address search using POST.']);
}

try {
    csrf_check();
} catch (Throwable $ex) {
    $respond(419, ['error' => 'Your session expired. Refresh the page and try again.']);
}

$mode = post('mode');
if (!in_array($mode, ['search', 'reverse'], true)) {
    $respond(400, ['error' => 'Choose an address search or reverse lookup.']);
}

$query = '';
$parameters = ['format' => 'jsonv2', 'addressdetails' => '0'];
if ($mode === 'search' || $mode === 'reverse') {
    $parameters['accept-language'] = 'bn,en';
}
if ($mode === 'search') {
    $query = trim(preg_replace('/[\x00-\x1F\x7F]/u', ' ', post('query')) ?? '');
    if (mb_strlen($query) < 4 || mb_strlen($query) > 200) {
        $respond(422, ['error' => 'Enter an address between 4 and 200 characters.']);
    }
    if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', $query)
        || preg_match('/\+?\d(?:[\s().-]*\d){7,14}/', $query)) {
        $respond(422, ['error' => 'Remove email addresses and phone numbers before searching.']);
    }
    $parameters['q'] = $query;
    $parameters['limit'] = '5';
} else {
    $coordinates = location_coordinates(post('latitude'), post('longitude'));
    if (!$coordinates) {
        $respond(422, ['error' => 'Select a valid map location first.']);
    }
    $parameters['lat'] = (string)$coordinates['latitude'];
    $parameters['lon'] = (string)$coordinates['longitude'];
    $parameters['zoom'] = '18';
}

$cacheKey = hash(
    'sha256',
    $mode . "\0bn,en\0" . mb_strtolower($mode === 'search' ? $query : $parameters['lat'] . ',' . $parameters['lon'])
);
$cache = $pdo->prepare(
    'SELECT response_json FROM location_geocode_cache WHERE cache_key = ? AND expires_at > NOW()'
);
$cache->execute([$cacheKey]);
$cached = $cache->fetchColumn();
if ($cached !== false) {
    echo $cached;
    exit;
}

$contact = getenv('LOCALFIX_NOMINATIM_CONTACT');
if ($contact === false || !filter_var($contact, FILTER_VALIDATE_EMAIL)) {
    $respond(503, ['error' => 'Address search is not configured. Set LOCALFIX_NOMINATIM_CONTACT to a support email address.']);
}
if (!function_exists('curl_init')) {
    $respond(503, ['error' => 'Address search requires the PHP cURL extension.']);
}

try {
    $pdo->query("SELECT pg_advisory_lock(hashtext('localfix_nominatim_global'))");
} catch (Throwable $lockEx) {
    error_log('[LocalFix] Advisory lock failed: ' . $lockEx->getMessage());
    $respond(503, ['error' => 'Address search is busy. Please try again shortly.']);
}

try {
    $cache->execute([$cacheKey]);
    $cached = $cache->fetchColumn();
    if ($cached !== false) {
        echo $cached;
        exit;
    }

    $lastRequest = $pdo->query('SELECT last_request_at FROM location_api_state WHERE id = 1')->fetchColumn();
    if ($lastRequest !== false && $lastRequest !== null) {
        $elapsed = (float)$pdo->query(
            'SELECT EXTRACT(EPOCH FROM (CLOCK_TIMESTAMP() - last_request_at)) FROM location_api_state WHERE id = 1'
        )->fetchColumn();
        if ($elapsed >= 0 && $elapsed < 1) {
            usleep((int)ceil((1 - $elapsed) * 1000000));
        }
    }
    $pdo->exec('UPDATE location_api_state SET last_request_at = CLOCK_TIMESTAMP() WHERE id = 1');

    $url = 'https://nominatim.openstreetmap.org/' . ($mode === 'search' ? 'search' : 'reverse')
        . '?' . http_build_query($parameters, '', '&', PHP_QUERY_RFC3986);
    $site = rtrim((string)(getenv('LOCALFIX_PUBLIC_URL') ?: 'http://localhost/LocalFix'), '/');
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_USERAGENT => 'LocalFix/1.0 (' . $site . '; contact: ' . $contact . ')',
        CURLOPT_HTTPHEADER => ['Accept: application/json'],
    ]);
    $body = curl_exec($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    $curlError = curl_error($curl);
    curl_close($curl);

    if ($body === false || $status < 200 || $status >= 300) {
        error_log('[LocalFix] Nominatim request failed' . ($curlError !== '' ? ': ' . $curlError : ' (HTTP ' . $status . ')'));
        $respond(502, ['error' => 'Address search is temporarily unavailable. Please try again later.']);
    }

    $decoded = json_decode($body, true);
    $items = $mode === 'search' ? $decoded : [$decoded];
    if (!is_array($items)) {
        error_log('[LocalFix] Nominatim returned an invalid response.');
        $respond(502, ['error' => 'Address search returned an invalid response.']);
    }

    $results = [];
    foreach ($items as $item) {
        if (!is_array($item) || !isset($item['lat'], $item['lon'], $item['display_name'])) {
            continue;
        }
        $point = location_coordinates($item['lat'], $item['lon']);
        if ($point) {
            $results[] = [
                'latitude' => $point['latitude'],
                'longitude' => $point['longitude'],
                'display_name' => mb_substr((string)$item['display_name'], 0, 500),
            ];
        }
    }

    $response = json_encode(['results' => $results], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (!is_string($response)) {
        throw new RuntimeException('Could not encode geocoding response.');
    }

    $save = $pdo->prepare(
        "INSERT INTO location_geocode_cache (cache_key, response_json, expires_at)
         VALUES (?, ?, NOW() + INTERVAL '30 days')
         ON CONFLICT (cache_key) DO UPDATE
           SET response_json = EXCLUDED.response_json,
               expires_at = EXCLUDED.expires_at"
    );
    $save->execute([$cacheKey, $response]);
    echo $response;
} catch (Throwable $ex) {
    if (http_response_code() < 400) {
        error_log('[LocalFix] Location search failed: ' . $ex->getMessage());
        $respond(500, ['error' => 'Address search failed. Please try again.']);
    }
    throw $ex;
} finally {
    try {
        $pdo->query("SELECT pg_advisory_unlock(hashtext('localfix_nominatim_global'))");
    } catch (Throwable $unlockEx) {
        error_log('[LocalFix] Advisory unlock failed: ' . $unlockEx->getMessage());
    }
}
