<?php
/**
 * Toggle provider live online status and broadcast current GPS coordinates.
 * Used by provider/index.php Go Online / Share Location toggle.
 */
require __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../config/location.php';

$isAjax = (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'fetch');
if ($isAjax && !is_logged_in()) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'message' => 'Please sign in first.']);
    exit;
}

require_role('provider');

if (!is_post()) {
    redirect('provider/index.php');
}
csrf_check();

$respond = static function (bool $ok, string $message, array $extra = [], int $status = 200) use ($isAjax): void {
    if ($isAjax) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(array_merge(['ok' => $ok, 'message' => $message], $extra), JSON_UNESCAPED_UNICODE);
        exit;
    }
    redirect('provider/index.php', $message, $ok ? 'success' : 'warning');
};

if (!localfix_column_exists('provider_profiles', 'is_online')
    || !localfix_column_exists('provider_profiles', 'current_lat')
    || !localfix_column_exists('provider_profiles', 'current_lng')) {
    $respond(false, 'Live online status requires the latest database migration first.', [], 503);
}

$uid = (int)current_user()['id'];
$online = post('is_online') === '1';
$point = null;
$latIn = post('latitude');
$lngIn = post('longitude');
if ($latIn !== '' || $lngIn !== '') {
    $point = location_coordinates($latIn, $lngIn);
    if (!$point) {
        $respond(false, 'Invalid coordinates supplied.', [], 422);
    }
}

try {
    $st = $pdo->prepare(
        "SELECT id, latitude, longitude, current_lat, current_lng FROM provider_profiles WHERE user_id = ?"
    );
    $st->execute([$uid]);
    $profile = $st->fetch();
    if (!$profile) {
        $respond(false, 'Provider profile not found.', [], 404);
    }

    $sets = ['is_online = ?'];
    $vals = [$online ? 'true' : 'false'];
    if ($point) {
        $sets[] = 'current_lat = ?';
        $sets[] = 'current_lng = ?';
        $vals[] = $point['latitude'];
        $vals[] = $point['longitude'];
        if ($profile['latitude'] === null || $profile['longitude'] === null) {
            $sets[] = 'latitude = ?';
            $sets[] = 'longitude = ?';
            $vals[] = $point['latitude'];
            $vals[] = $point['longitude'];
        }
    }
    if (localfix_column_exists('provider_profiles', 'location_updated_at')) {
        $sets[] = 'location_updated_at = NOW()';
    }
    $vals[] = (int)$profile['id'];

    $upd = $pdo->prepare("UPDATE provider_profiles SET " . implode(', ', $sets) . " WHERE id = ?");
    $upd->execute($vals);

    $latOut = $point ? $point['latitude'] : ($profile['current_lat'] ?? $profile['latitude']);
    $lngOut = $point ? $point['longitude'] : ($profile['current_lng'] ?? $profile['longitude']);

    $msg = $online
        ? ($point ? 'You are now Online with live location shared.' : 'You are now Online.')
        : 'You are now Offline.';

    $respond(true, $msg, [
        'is_online' => $online,
        'latitude'  => $latOut !== null ? (float)$latOut : null,
        'longitude' => $lngOut !== null ? (float)$lngOut : null,
    ]);
} catch (Throwable $ex) {
    handle_exception($ex, 'provider live status');
    $respond(false, 'Could not update online status right now.', [], 500);
}
