<?php
/**
 * LocalFix - presentation and domain helpers.
 * Formatting, badges, star ratings, pagination and notification fan-out.
 */

require_once __DIR__ . '/i18n.php';

const LOCALFIX_CURRENCY = '৳';

/* ------------------------------------------------------------ Formatting -- */

function money($amount): string {
    return LOCALFIX_CURRENCY . number_format((float)$amount, 2);
}

function money_short($amount): string {
    $amount = (float)$amount;
    if ($amount >= 100000) {
        return LOCALFIX_CURRENCY . number_format($amount / 100000, 1) . 'L';
    }
    if ($amount >= 1000) {
        return LOCALFIX_CURRENCY . number_format($amount / 1000, 1) . 'k';
    }
    return LOCALFIX_CURRENCY . number_format($amount, 0);
}

function nice_date(?string $date, string $format = 'd M Y'): string {
    if (!$date) {
        return '-';
    }
    $ts = strtotime($date);
    return $ts ? date($format, $ts) : '-';
}

function nice_time(?string $time): string {
    if (!$time) {
        return '-';
    }
    $ts = strtotime($time);
    if (!$ts) {
        return '-';
    }
    $h = (int)date('G', $ts);
    $m = date('i', $ts);
    $suffix = $h >= 12 ? 'PM' : 'AM';
    $h12 = $h % 12 ?: 12;
    return $h12 . ':' . $m . ' ' . $suffix;
}

function nice_datetime(?string $value, string $format = 'd M Y, g:i A'): string {
    if (!$value) {
        return '-';
    }
    $ts = strtotime($value);
    return $ts ? date($format, $ts) : '-';
}

function time_ago(?string $value): string {
    if (!$value) {
        return '-';
    }
    $ts = strtotime($value);
    if (!$ts) {
        return '-';
    }
    $diff = time() - $ts;
    if ($diff < 60)     return 'just now';
    if ($diff < 3600)   return floor($diff / 60) . 'm ago';
    if ($diff < 86400)  return floor($diff / 3600) . 'h ago';
    if ($diff < 604800) return floor($diff / 86400) . 'd ago';
    return date('d M Y', $ts);
}

/** Human label for a booking status, e.g. "in_progress" -> "In Progress". */
function label(string $value): string {
    return ucwords(str_replace('_', ' ', $value));
}

/* ---------------------------------------------------------------- Badges -- */

function booking_status_meta(string $status): array {
    $map = [
        'pending'     => ['Waiting for provider', 'warning'],
        'confirmed'   => ['Confirmed / Accepted', 'info'],
        'in_progress' => ['On the way / In progress', 'primary'],
        'completed'   => ['Completed', 'success'],
        'rejected'    => ['Declined', 'danger'],
        'cancelled'   => ['Cancelled', 'secondary'],
    ];
    return $map[$status] ?? [label($status), 'secondary'];
}

function booking_status_badge(string $status, bool $hasDispute = false): string {
    [$text, $color] = booking_status_meta($status);
    $badge = '<span class="badge status-badge bg-' . $color . '" data-i18n="' . e($text) . '">' . e(lf_t($text)) . '</span>';
    if ($hasDispute) {
        $badge .= ' <span class="badge status-badge bg-danger-subtle text-danger-emphasis border border-danger-subtle" data-i18n="Disputed">' . e(lf_t('Disputed')) . '</span>';
    }
    return $badge;
}

/**
 * Returns cheerful color accent classes/tokens for service categories so everyday users
 * recognize Electrical, Plumbing, AC, Cleaning, Painting, and Carpentry at a glance.
 *
 * @return array{bg:string,fg:string,border:string}
 */
function lf_category_theme(string $name, string $icon = ''): array {
    $haystack = strtolower($name . ' ' . $icon);
    if (str_contains($haystack, 'elect') || str_contains($icon, '⚡')) {
        return ['bg' => '#FEF3C7', 'fg' => '#B45309', 'border' => '#FDE68A'];
    }
    if (str_contains($haystack, 'plumb') || str_contains($icon, '🔧') || str_contains($icon, '🚰')) {
        return ['bg' => '#E0F2FE', 'fg' => '#0369A1', 'border' => '#BAE6FD'];
    }
    if (str_contains($haystack, 'ac') || str_contains($haystack, 'cool') || str_contains($icon, '❄')) {
        return ['bg' => '#CFFAFE', 'fg' => '#0E7490', 'border' => '#A5F3FC'];
    }
    if (str_contains($haystack, 'clean') || str_contains($icon, '🧹')) {
        return ['bg' => '#D1FAE5', 'fg' => '#047857', 'border' => '#A7F3D0'];
    }
    if (str_contains($haystack, 'paint') || str_contains($icon, '🎨')) {
        return ['bg' => '#EDE9FE', 'fg' => '#6D28D9', 'border' => '#DDD6FE'];
    }
    if (str_contains($haystack, 'carp') || str_contains($haystack, 'wood') || str_contains($icon, '🪚') || str_contains($icon, '🔨')) {
        return ['bg' => '#FFEDD5', 'fg' => '#C2410C', 'border' => '#FED7AA'];
    }
    return ['bg' => '#EFF6FF', 'fg' => '#1D4ED8', 'border' => '#BFDBFE'];
}

function payment_status_badge(string $status): string {
    $map = ['unpaid' => ['Unpaid', 'warning'], 'paid' => ['Paid', 'success'], 'refunded' => ['Refunded', 'secondary']];
    [$text, $color] = $map[$status] ?? [label($status), 'secondary'];
    return '<span class="badge status-badge bg-' . $color . '" data-i18n="' . e($text) . '">' . e(lf_t($text)) . '</span>';
}

function role_badge(string $role): string {
    $map = ['admin' => ['Admin', 'dark'], 'provider' => ['Provider', 'primary'], 'customer' => ['Customer', 'success']];
    [$text, $color] = $map[$role] ?? [label($role), 'secondary'];
    return '<span class="badge status-badge bg-' . $color . '">' . e($text) . '</span>';
}

function user_status_badge(string $status): string {
    return $status === 'active'
        ? '<span class="badge status-badge bg-success">Active</span>'
        : '<span class="badge status-badge bg-secondary">Blocked</span>';
}

function verification_badge(string $status): string {
    $map = [
        'verified' => ['Verified', 'success'],
        'pending'  => ['Pending review', 'warning'],
        'rejected' => ['Rejected', 'danger'],
    ];
    [$text, $color] = $map[$status] ?? [label($status), 'secondary'];
    return '<span class="badge status-badge bg-' . $color . '">' . e($text) . '</span>';
}

function complaint_status_badge(string $status): string {
    $map = ['open' => ['Open', 'danger'], 'investigating' => ['Investigating', 'warning'], 'resolved' => ['Resolved', 'success']];
    [$text, $color] = $map[$status] ?? [label($status), 'secondary'];
    return '<span class="badge status-badge bg-' . $color . '">' . e($text) . '</span>';
}

/* ----------------------------------------------------------------- Stars -- */

/**
 * Renders a 5-star display. $rating is a float; optional $count shows "12 reviews".
 */
function stars($rating, ?int $count = null, string $size = ''): string {
    $rating = max(0.0, min(5.0, (float)$rating));
    $full   = (int)floor($rating);
    $half   = ($rating - $full) >= 0.25 && ($rating - $full) < 0.75;
    $out    = '<span class="stars' . ($size ? ' stars-' . e($size) : '') . '" aria-label="'
              . e(number_format($rating, 1)) . ' out of 5">';
    for ($i = 1; $i <= 5; $i++) {
        $out .= $i <= $full ? '★' : (($i === $full + 1 && $half) ? '⯨' : '☆');
    }
    $out .= '</span>';
    if ($count !== null) {
        $out .= ' <span class="text-muted small">' . (int)$count . ' review' . ($count === 1 ? '' : 's') . '</span>';
    }
    return $out;
}

function rating_summary($rating, int $count): string {
    if ($count === 0) {
        return '<span class="text-muted small">No reviews yet</span>';
    }
    return stars($rating) . ' <b>' . e(number_format((float)$rating, 1)) . '</b>'
         . ' <span class="text-muted small">(' . $count . ')</span>';
}

/* --------------------------------------------------------------- Avatar --- */

function initials(string $name): string {
    $parts = preg_split('/\s+/', trim($name)) ?: [];
    $first = mb_substr($parts[0] ?? '', 0, 1);
    $last  = count($parts) > 1 ? mb_substr((string)end($parts), 0, 1) : '';
    return mb_strtoupper($first . $last) ?: '?';
}

function avatar(string $name, string $size = ''): string {
    $style = $size ? ' avatar-' . e($size) : '';
    return '<span class="avatar' . $style . '" aria-hidden="true">' . e(initials($name)) . '</span>';
}

/* ------------------------------------------------------------ Pagination -- */

/**
 * @return array{offset:int,per_page:int,page:int,pages:int,total:int}
 */
function paginate(int $total, int $perPage = 12, ?int $page = null): array {
    $perPage = max(1, $perPage);
    $pages   = max(1, (int)ceil($total / $perPage));
    $page    = $page ?? (int)(query('page', '1'));
    if ($page < 1) {
        $page = 1;
    }
    if ($page > $pages) {
        $page = $pages;
    }
    return ['offset' => ($page - 1) * $perPage, 'per_page' => $perPage, 'page' => $page, 'pages' => $pages, 'total' => $total];
}

/** Renders Bootstrap pagination for the current query string. */
function render_pagination(array $p, string $baseFile): string {
    if ($p['pages'] < 2) {
        return '';
    }
    $qs = static function (int $n) use ($baseFile) {
        $params = $_GET;
        $params['page'] = $n;
        return e($baseFile . '?' . http_build_query($params));
    };
    $out = '<nav aria-label="Pagination"><ul class="pagination pagination-sm justify-content-center mt-4">';
    $out .= '<li class="page-item' . ($p['page'] <= 1 ? ' disabled' : '') . '">'
          . '<a class="page-link" href="' . $qs(max(1, $p['page'] - 1)) . '">Previous</a></li>';
    $from = max(1, $p['page'] - 2);
    $to   = min($p['pages'], $p['page'] + 2);
    if ($from > 1) {
        $out .= '<li class="page-item"><a class="page-link" href="' . $qs(1) . '">1</a></li>';
        if ($from > 2) {
            $out .= '<li class="page-item disabled"><span class="page-link">…</span></li>';
        }
    }
    for ($i = $from; $i <= $to; $i++) {
        $out .= '<li class="page-item' . ($i === $p['page'] ? ' active' : '') . '">'
              . '<a class="page-link" href="' . $qs($i) . '">' . $i . '</a></li>';
    }
    if ($to < $p['pages']) {
        if ($to < $p['pages'] - 1) {
            $out .= '<li class="page-item disabled"><span class="page-link">…</span></li>';
        }
        $out .= '<li class="page-item"><a class="page-link" href="' . $qs($p['pages']) . '">' . $p['pages'] . '</a></li>';
    }
    $out .= '<li class="page-item' . ($p['page'] >= $p['pages'] ? ' disabled' : '') . '">'
          . '<a class="page-link" href="' . $qs(min($p['pages'], $p['page'] + 1)) . '">Next</a></li>';
    return $out . '</ul></nav>';
}

/* ------------------------------------------------------- Notifications --- */

/**
 * Queues an in-app notification. Never throws, so it is safe to call inside a
 * request that is already inside a transaction.
 */
function notify(int $userId, string $title, string $message, string $link = '', string $kind = 'general'): bool {
    if ($userId <= 0) {
        return false;
    }
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        return false;
    }
    try {
        return $pdo->prepare("INSERT INTO notifications(user_id,title,message,link,kind) VALUES(?,?,?,?,?)")
                    ->execute([$userId, mb_substr($title, 0, 200), $message, $link, $kind]);
    } catch (Throwable $e) {
        error_log('[LocalFix] notify failed: ' . $e->getMessage());
        return false;
    }
}

function notify_admins(string $title, string $message, string $link = '', string $kind = 'admin'): int {
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        error_log('[LocalFix] admin notification skipped: database unavailable');
        return 0;
    }

    try {
        $adminIds = $pdo->query("SELECT id FROM users WHERE role = 'admin' AND status = 'active'")
            ->fetchAll(PDO::FETCH_COLUMN);
        $sent = 0;
        foreach ($adminIds as $adminId) {
            $sent += notify((int)$adminId, $title, $message, $link, $kind) ? 1 : 0;
        }
        if (!$adminIds) {
            error_log('[LocalFix] admin notification skipped: no active admin accounts');
        }
        return $sent;
    } catch (Throwable $e) {
        error_log('[LocalFix] admin notification failed: ' . $e->getMessage());
        return 0;
    }
}

function unread_notification_count(int $userId): int {
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO || $userId <= 0) {
        return 0;
    }
    try {
        $st = $pdo->prepare("SELECT COUNT(*) FROM notifications WHERE user_id=? AND is_read=0");
        $st->execute([$userId]);
        return (int)$st->fetchColumn();
    } catch (Throwable $e) {
        error_log('[LocalFix] unread notification count failed: ' . $e->getMessage());
        return 0;
    }
}

function recent_notifications(int $userId, int $limit = 6): array {
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO || $userId <= 0) {
        return [];
    }
    $limit = max(1, min(20, $limit));
    try {
        $st = $pdo->prepare(
            "SELECT id, title, message, link, kind, is_read, created_at
               FROM notifications
              WHERE user_id = ?
              ORDER BY is_read ASC, created_at DESC, id DESC
              LIMIT $limit"
        );
        $st->execute([$userId]);
        return $st->fetchAll();
    } catch (Throwable $e) {
        error_log('[LocalFix] recent notifications failed: ' . $e->getMessage());
        return [];
    }
}

/* ----------------------------------------------------- Schema introspection - */

/**
 * Fetches upgrade table/column presence at most once per session (or per request)
 * in a single combined query, avoiding repeated information_schema round-trips.
 *
 * @return array{tables:array<string,bool>,columns:array<string,bool>}
 */
function localfix_schema_flags(): array {
    static $requestFlags = null;
    if ($requestFlags !== null) {
        return $requestFlags;
    }

    $now = time();
    if (session_status() === PHP_SESSION_ACTIVE && isset($_SESSION['_lf_schema_flags']) && is_array($_SESSION['_lf_schema_flags'])) {
        $sess = $_SESSION['_lf_schema_flags'];
        if (($sess['expires_at'] ?? 0) > $now && isset($sess['tables'], $sess['columns'])) {
            return $requestFlags = [
                'tables'  => $sess['tables'],
                'columns' => $sess['columns'],
            ];
        }
    }

    $default = [
        'tables' => [
            'favorite_providers' => false,
            'booking_messages'   => false,
        ],
        'columns' => [
            'bookings.accepted_at'                    => false,
            'bookings.started_at'                     => false,
            'bookings.cancelled_at'                   => false,
            'provider_profiles.is_online'             => false,
            'provider_profiles.current_lat'           => false,
            'provider_profiles.current_lng'           => false,
            'provider_profiles.location_updated_at'   => false,
        ],
    ];

    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        return $requestFlags = $default;
    }

    try {
        $row = $pdo->query(
            "SELECT
                (to_regclass('public.favorite_providers') IS NOT NULL) AS tbl_fav,
                (to_regclass('public.booking_messages') IS NOT NULL) AS tbl_chat,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'accepted_at') AS col_acc,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'started_at') AS col_str,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'cancelled_at') AS col_can,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'provider_profiles' AND column_name = 'is_online') AS col_pp_online,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'provider_profiles' AND column_name = 'current_lat') AS col_pp_lat,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'provider_profiles' AND column_name = 'current_lng') AS col_pp_lng,
                EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'provider_profiles' AND column_name = 'location_updated_at') AS col_pp_loc_at"
        )->fetch(PDO::FETCH_ASSOC) ?: [];

        $flags = [
            'tables' => [
                'favorite_providers' => !empty($row['tbl_fav']),
                'booking_messages'   => !empty($row['tbl_chat']),
            ],
            'columns' => [
                'bookings.accepted_at'                    => !empty($row['col_acc']),
                'bookings.started_at'                     => !empty($row['col_str']),
                'bookings.cancelled_at'                   => !empty($row['col_can']),
                'provider_profiles.is_online'             => !empty($row['col_pp_online']),
                'provider_profiles.current_lat'           => !empty($row['col_pp_lat']),
                'provider_profiles.current_lng'           => !empty($row['col_pp_lng']),
                'provider_profiles.location_updated_at'   => !empty($row['col_pp_loc_at']),
            ],
        ];
        $allReady = !in_array(false, $flags['tables'], true) && !in_array(false, $flags['columns'], true);

        if (session_status() === PHP_SESSION_ACTIVE && !empty($_SESSION['user'])) {
            $_SESSION['_lf_schema_flags'] = [
                'tables'     => $flags['tables'],
                'columns'    => $flags['columns'],
                'expires_at' => $now + ($allReady ? 3600 : 60),
            ];
        }
        return $requestFlags = $flags;
    } catch (Throwable $e) {
        error_log('[LocalFix] schema probe failed: ' . $e->getMessage());
        return $requestFlags = $default;
    }
}

function localfix_table_exists(string $table): bool {
    static $extra = [];
    if (!preg_match('/\A[a-z0-9_]+\z/', $table)) {
        return false;
    }
    $flags = localfix_schema_flags();
    if (array_key_exists($table, $flags['tables'])) {
        return $flags['tables'][$table];
    }
    if (isset($extra[$table])) {
        return $extra[$table];
    }
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        return false;
    }
    try {
        $st = $pdo->prepare('SELECT to_regclass(?) IS NOT NULL');
        $st->execute(['public.' . $table]);
        return $extra[$table] = (bool)$st->fetchColumn();
    } catch (Throwable $e) {
        error_log('[LocalFix] table check failed: ' . $e->getMessage());
        return $extra[$table] = false;
    }
}

function localfix_column_exists(string $table, string $column): bool {
    static $extra = [];
    if (!preg_match('/\A[a-z0-9_]+\z/', $table) || !preg_match('/\A[a-z0-9_]+\z/', $column)) {
        return false;
    }
    $key = $table . '.' . $column;
    $flags = localfix_schema_flags();
    if (array_key_exists($key, $flags['columns'])) {
        return $flags['columns'][$key];
    }
    if (isset($extra[$key])) {
        return $extra[$key];
    }
    $pdo = $GLOBALS['pdo'] ?? null;
    if (!$pdo instanceof PDO) {
        return false;
    }
    try {
        $st = $pdo->prepare(
            "SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = ? AND column_name = ? LIMIT 1"
        );
        $st->execute([$table, $column]);
        return $extra[$key] = (bool)$st->fetchColumn();
    } catch (Throwable $e) {
        error_log('[LocalFix] column check failed: ' . $e->getMessage());
        return $extra[$key] = false;
    }
}

/* ------------------------------------------------------ Booking statuses -- */

/** Renders a visual status stepper with timestamps for booking details and dashboards. */
function render_booking_stepper(array $booking, bool $hasDispute = false, bool $compact = false): string {
    $status = (string)($booking['status'] ?? 'pending');
    $isTerminalStop = in_array($status, ['cancelled', 'rejected'], true);

    $createdAt   = !empty($booking['created_at']) ? nice_datetime((string)$booking['created_at'], 'd M, g:i A') : null;
    $acceptedAt  = !empty($booking['accepted_at']) ? nice_datetime((string)$booking['accepted_at'], 'd M, g:i A') : null;
    $startedAt   = !empty($booking['started_at']) ? nice_datetime((string)$booking['started_at'], 'd M, g:i A') : null;
    $completedAt = !empty($booking['completed_at']) ? nice_datetime((string)$booking['completed_at'], 'd M, g:i A') : null;
    $cancelledAt = !empty($booking['cancelled_at']) ? nice_datetime((string)$booking['cancelled_at'], 'd M, g:i A') : null;

    if ($isTerminalStop) {
        $steps = [
            [
                'label' => 'Pending',
                'time'  => $createdAt,
                'state' => 'done',
                'icon'  => '✓',
            ],
            [
                'label' => $status === 'cancelled' ? 'Cancelled' : 'Declined',
                'time'  => $cancelledAt ?: (!empty($booking['cancel_reason']) ? excerpt((string)$booking['cancel_reason'], 32) : null),
                'state' => 'failed',
                'icon'  => '✕',
            ],
        ];
    } else {
        $orderMap = ['pending' => 0, 'confirmed' => 1, 'in_progress' => 2, 'completed' => 3];
        $idx = $orderMap[$status] ?? 0;

        $steps = [
            [
                'label' => 'Pending',
                'time'  => $createdAt,
                'state' => $idx > 0 ? 'done' : 'current',
                'icon'  => $idx > 0 ? '✓' : '●',
            ],
            [
                'label' => 'Confirmed',
                'time'  => $acceptedAt ?: ($idx >= 1 ? 'Accepted' : null),
                'state' => $idx > 1 ? 'done' : ($idx === 1 ? 'current' : 'todo'),
                'icon'  => $idx > 1 ? '✓' : ($idx === 1 ? '●' : '○'),
            ],
            [
                'label' => 'On the way',
                'time'  => $startedAt ?: ($idx >= 2 ? 'In progress' : null),
                'state' => $idx > 2 ? 'done' : ($idx === 2 ? 'current' : 'todo'),
                'icon'  => $idx > 2 ? '✓' : ($idx === 2 ? '●' : '○'),
            ],
            [
                'label' => 'Completed',
                'time'  => $completedAt,
                'state' => $idx >= 3 ? 'done' : 'todo',
                'icon'  => $idx >= 3 ? '✓' : '○',
            ],
        ];
        $pct = (int)round(($idx / 3) * 100);
    }

    if ($isTerminalStop) {
        $pct = 100;
    }

    if ($hasDispute) {
        $steps[] = [
            'label' => 'Disputed',
            'time'  => 'Under review',
            'state' => 'dispute',
            'icon'  => '!',
        ];
    }

    $cls = 'lf-stepper' . ($compact ? ' lf-stepper-compact' : '');
    $html = '<div class="lf-stepper-wrap' . ($compact ? ' is-compact' : '') . '">';
    if (!$compact) {
        $barClass = $isTerminalStop ? ' bg-danger' : ($hasDispute ? ' bg-warning' : '');
        $html .= '<div class="lf-stepper-bar" aria-hidden="true"><div class="lf-stepper-bar-fill' . $barClass . '" style="width:' . $pct . '%"></div></div>';
    }
    $html .= '<div class="' . $cls . '" role="list" aria-label="Booking progress">';
    foreach ($steps as $step) {
        $html .= '<div class="lf-stepper-item is-' . e($step['state']) . '" role="listitem">';
        $html .= '<span class="lf-stepper-dot" aria-hidden="true">' . e($step['icon']) . '</span>';
        $html .= '<span class="lf-stepper-body">';
        $html .= '<span class="lf-stepper-label" data-i18n="' . e($step['label']) . '">' . e(lf_t($step['label'])) . '</span>';
        if (!$compact && !empty($step['time'])) {
            $html .= '<span class="lf-stepper-time">' . e($step['time']) . '</span>';
        }
        $html .= '</span></div>';
    }
    $html .= '</div></div>';
    return $html;
}

function is_safe_internal_link(string $target): bool {
    $target = trim($target);
    if ($target === '' || preg_match('/[\r\n\0]/', $target)) {
        return false;
    }
    if (preg_match('#\A(?:[a-z][a-z0-9+.-]*:|//)#i', $target)) {
        return false;
    }
    return true;
}

/** Which statuses a provider may move a booking to, keyed by current status. */
function provider_transitions(): array {
    return [
        'pending'     => ['confirmed', 'rejected', 'cancelled'],
        'confirmed'   => ['in_progress', 'cancelled'],
        'in_progress' => ['completed'],
        'completed'   => [],
        'rejected'    => [],
        'cancelled'   => [],
    ];
}

function can_transition(string $from, string $to): bool {
    return in_array($to, provider_transitions()[$from] ?? [], true);
}

/** A customer may cancel while the job has not started or finished. */
function customer_can_cancel(string $status): bool {
    return in_array($status, ['pending', 'confirmed'], true);
}

function payment_open_statuses(): array {
    return ['confirmed', 'in_progress', 'completed'];
}

function is_payable(array $booking): bool {
    return in_array($booking['status'], payment_open_statuses(), true)
        && $booking['payment_status'] === 'unpaid';
}

const BOOKING_STATUSES = ['pending', 'confirmed', 'rejected', 'in_progress', 'completed', 'cancelled'];

/* ------------------------------------------------------------ Misc utils -- */

function excerpt(?string $text, int $len = 120): string {
    $text = trim((string)$text);
    if ($text === '') {
        return '';
    }
    if (mb_strlen($text) <= $len) {
        return $text;
    }
    return rtrim(mb_substr($text, 0, $len - 1)) . '…';
}

function is_valid_date(string $date): bool {
    $d = DateTime::createFromFormat('Y-m-d', $date);
    return $d !== false && $d->format('Y-m-d') === $date;
}

function is_valid_time(string $time): bool {
    $t = DateTime::createFromFormat('H:i', $time);
    return $t !== false && $t->format('H:i') === $time;
}

/** Escapes LIKE wildcards so a user's "%" is searched for literally. */
function like_escape(string $value): string {
    return str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $value);
}

/** Where should "My Bookings" live for the current role? */
function bookings_url_for(?string $role = null): string {
    $role = $role ?? user_role();
    if ($role === 'provider') {
        return 'provider/bookings.php';
    }
    if ($role === 'admin') {
        return 'admin/bookings.php';
    }
    return 'customer/bookings.php';
}

function dashboard_url_for(?string $role = null): string {
    $role = $role ?? user_role();
    if ($role === 'admin') {
        return 'admin/index.php';
    }
    if ($role === 'provider') {
        return 'provider/index.php';
    }
    return 'customer/index.php';
}
