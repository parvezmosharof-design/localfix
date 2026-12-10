<?php
/**
 * Toggle a verified provider in the signed-in customer's saved/favorite list.
 * Supports progressive-enhancement JSON fetch and standard PRG form submits.
 */
require __DIR__ . '/config/database.php';

$isAjax = (($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'fetch');
if ($isAjax && !is_logged_in()) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'message' => 'Please sign in as a customer first.']);
    exit;
}

require_role('customer');

if (!is_post()) {
    redirect('providers.php');
}
csrf_check();

$uid        = (int)current_user()['id'];
$providerId = (int)post('provider_id');
$returnTo   = trim((string)post('return_to'));
$returnTo   = ltrim($returnTo, '/');
if ($returnTo === '' || !is_safe_internal_link($returnTo)) {
    $returnTo = 'providers.php';
}

$respond = static function (bool $ok, string $message, array $extra = [], int $status = 200) use ($isAjax, $returnTo): void {
    if ($isAjax) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(array_merge(['ok' => $ok, 'message' => $message], $extra), JSON_UNESCAPED_UNICODE);
        exit;
    }
    if (!$ok) {
        flash('warning', $message);
        redirect($returnTo);
    }
    redirect($returnTo, $message);
};

if (!localfix_table_exists('favorite_providers')) {
    $respond(false, 'Saved providers require the latest database migration first.', [], 503);
}

$provSt = $pdo->prepare(
    "SELECT pp.id, u.name
       FROM provider_profiles pp
       JOIN users u ON u.id = pp.user_id
      WHERE pp.id = ? AND pp.verification_status = 'verified'
        AND u.status = 'active' AND u.role = 'provider'"
);
$provSt->execute([$providerId]);
$provider = $provSt->fetch();

if (!$provider) {
    $respond(false, 'That verified provider could not be found.', [], 404);
}

try {
    $checkSt = $pdo->prepare(
        "SELECT 1 FROM favorite_providers WHERE customer_id = ? AND provider_id = ?"
    );
    $checkSt->execute([$uid, $providerId]);

    if ($checkSt->fetchColumn()) {
        $pdo->prepare(
            "DELETE FROM favorite_providers WHERE customer_id = ? AND provider_id = ?"
        )->execute([$uid, $providerId]);
        $saved = false;
        $message = $provider['name'] . ' removed from saved providers.';
    } else {
        $pdo->prepare(
            "INSERT INTO favorite_providers (customer_id, provider_id)
             VALUES (?, ?)
             ON CONFLICT (customer_id, provider_id) DO NOTHING"
        )->execute([$uid, $providerId]);
        $saved = true;
        $message = $provider['name'] . ' saved to your favorite providers.';
    }

    $respond(true, $message, ['saved' => $saved, 'provider_id' => $providerId]);
} catch (Throwable $ex) {
    handle_exception($ex, 'favorite provider toggle');
    $respond(false, 'Could not update saved providers right now. Please try again.', [], 500);
}
