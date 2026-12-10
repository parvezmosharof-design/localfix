<?php
/**
 * Lightweight AJAX chat endpoint scoped to a single booking (Customer <-> Provider).
 * Supports polling (GET ?booking_id=ID&after_id=N) and sending messages (POST).
 */
require __DIR__ . '/config/database.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$json = static function (int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
};

if (!is_logged_in()) {
    $json(401, ['ok' => false, 'message' => 'Please sign in to access booking chat.']);
}

$me  = current_user();
$uid = (int)$me['id'];
$bookingId = (int)(is_post() ? post('booking_id') : query('booking_id', '0'));

if ($bookingId <= 0) {
    $json(422, ['ok' => false, 'message' => 'Invalid booking ID.']);
}

$st = $pdo->prepare(
    "SELECT b.id, b.status, b.customer_id, b.provider_id,
            pp.user_id AS provider_user_id,
            cu.name AS customer_name,
            pu.name AS provider_name
       FROM bookings b
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users cu ON cu.id = b.customer_id
       JOIN users pu ON pu.id = pp.user_id
      WHERE b.id = ?"
);
$st->execute([$bookingId]);
$b = $st->fetch();

if (!$b) {
    $json(404, ['ok' => false, 'message' => 'Booking not found.']);
}

$isCustomer = $me['role'] === 'customer' && (int)$b['customer_id'] === $uid;
$isProvider = $me['role'] === 'provider' && (int)$b['provider_user_id'] === $uid;
$isAdmin    = $me['role'] === 'admin';

if (!$isCustomer && !$isProvider && !$isAdmin) {
    $json(403, ['ok' => false, 'message' => 'Access denied.']);
}

if (!localfix_table_exists('booking_messages')) {
    $json(200, ['ok' => true, 'migration_pending' => true, 'messages' => []]);
}

if (is_post()) {
    try {
        csrf_check();
    } catch (Throwable $ex) {
        $json(419, ['ok' => false, 'message' => 'Session expired. Refresh the page and try again.']);
    }

    if (!$isCustomer && !$isProvider) {
        $json(403, ['ok' => false, 'message' => 'Only the customer and assigned provider can send messages.']);
    }
    if (!in_array($b['status'], ['pending', 'confirmed', 'in_progress', 'completed'], true)) {
        $json(422, ['ok' => false, 'message' => 'Chat is closed for declined or cancelled bookings.']);
    }

    $text = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string)($_POST['message'] ?? '')) ?? '');
    if ($text === '') {
        $json(422, ['ok' => false, 'message' => 'Write a message before sending.']);
    }
    if (mb_strlen($text) > 1000) {
        $json(422, ['ok' => false, 'message' => 'Message must be 1,000 characters or fewer.']);
    }

    try {
        $ins = $pdo->prepare(
            "INSERT INTO public.booking_messages (booking_id, sender_id, message)
             VALUES (?, ?, ?)
             RETURNING id, created_at"
        );
        $ins->execute([$bookingId, $uid, $text]);
        $created = $ins->fetch();

        $recipientId = $isCustomer ? (int)$b['provider_user_id'] : (int)$b['customer_id'];
        if ($recipientId > 0) {
            notify($recipientId, 'New message on booking #' . $bookingId,
                $me['name'] . ': ' . excerpt($text, 90),
                'booking.php?id=' . $bookingId, 'booking');
        }

        $json(200, [
            'ok' => true,
            'message' => [
                'id'          => (int)$created['id'],
                'sender_id'   => $uid,
                'sender_name' => (string)$me['name'],
                'sender_role' => (string)$me['role'],
                'is_mine'     => true,
                'message'     => $text,
                'time_label'  => nice_datetime((string)$created['created_at'], 'g:i A'),
            ],
        ]);
    } catch (Throwable $ex) {
        handle_exception($ex, 'booking chat send');
        $json(500, ['ok' => false, 'message' => 'Message could not be sent right now.']);
    }
}

$afterId = max(0, (int)query('after_id', '0'));

try {
    $msgSt = $pdo->prepare(
        "SELECT m.id, m.sender_id, m.message, m.created_at, u.name AS sender_name, u.role AS sender_role
           FROM public.booking_messages m
           JOIN users u ON u.id = m.sender_id
          WHERE m.booking_id = ? AND m.id > ?
          ORDER BY m.id ASC
          LIMIT 100"
    );
    $msgSt->execute([$bookingId, $afterId]);
    $rows = $msgSt->fetchAll();

    $messages = [];
    foreach ($rows as $r) {
        $messages[] = [
            'id'          => (int)$r['id'],
            'sender_id'   => (int)$r['sender_id'],
            'sender_name' => (string)$r['sender_name'],
            'sender_role' => (string)$r['sender_role'],
            'is_mine'     => (int)$r['sender_id'] === $uid,
            'message'     => (string)$r['message'],
            'time_label'  => nice_datetime((string)$r['created_at'], 'd M, g:i A'),
        ];
    }

    $json(200, [
        'ok'       => true,
        'can_send' => ($isCustomer || $isProvider) && in_array($b['status'], ['pending', 'confirmed', 'in_progress', 'completed'], true),
        'messages' => $messages,
    ]);
} catch (Throwable $ex) {
    handle_exception($ex, 'booking chat fetch');
    $json(500, ['ok' => false, 'message' => 'Could not load chat messages.']);
}
