<?php
/**
 * Lightweight JSON endpoint for lazy-loading the navbar notifications dropdown.
 * Keeps standard page loads free of extra notification list queries.
 */
require __DIR__ . '/config/database.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (!is_logged_in()) {
    http_response_code(401);
    echo json_encode(['ok' => false, 'message' => 'Authentication required.']);
    exit;
}

$uid = (int)current_user()['id'];
$icons = [
    'booking'   => '📅',
    'payment'   => '💳',
    'review'    => '⭐',
    'admin'     => '🛡️',
    'complaint' => '📣',
    'account'   => '🔔',
    'general'   => '🔔',
];

$rows = recent_notifications($uid, 6);
$unread = 0;
$items = [];
foreach ($rows as $row) {
    $isRead = !empty($row['is_read']);
    if (!$isRead) {
        $unread++;
    }
    $items[] = [
        'id'      => (int)$row['id'],
        'title'   => (string)$row['title'],
        'message' => (string)($row['message'] ?? ''),
        'icon'    => $icons[$row['kind'] ?? 'general'] ?? '🔔',
        'is_read' => $isRead,
        'ago'     => time_ago((string)$row['created_at']),
    ];
}

// Re-use unread count cleanly when more than 6 unread items might exist.
$unreadTotal = $unread >= 6 ? unread_notification_count($uid) : $unread;

echo json_encode([
    'ok'         => true,
    'unread'     => $unreadTotal,
    'csrf_token' => csrf_token(),
    'items'      => $items,
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
