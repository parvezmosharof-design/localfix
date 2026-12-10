<?php
require __DIR__ . '/config/database.php';
require_login();

$uid = (int)current_user()['id'];

$filterParam = query('filter', 'all');
$allowedFilters = ['all', 'unread', 'booking', 'payment', 'review', 'complaint'];
$filter = in_array($filterParam, $allowedFilters, true) ? $filterParam : 'all';

$listBack = 'notifications.php' . ($filter !== 'all' ? '?filter=' . $filter : '');

if (is_post()) {
    csrf_check();
    $action = post('action');
    $id     = (int)post('id');
    $returnTo = ltrim(trim((string)post('return_to')), '/');
    $backTarget = ($returnTo !== '' && is_safe_internal_link($returnTo)) ? $returnTo : $listBack;

    if ($action === 'read_one' && $id > 0) {
        $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")->execute([$id, $uid]);
        $link = $pdo->prepare("SELECT link FROM notifications WHERE id = ? AND user_id = ?");
        $link->execute([$id, $uid]);
        $target = ltrim(trim((string)$link->fetchColumn()), '/');
        if ($target !== '' && is_safe_internal_link($target)) {
            redirect($target);
        }
        redirect($backTarget);
    }

    if ($action === 'read_all') {
        $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0")->execute([$uid]);
        redirect($backTarget, 'All notifications marked as read.');
    }

    if ($action === 'clear') {
        $pdo->prepare("DELETE FROM notifications WHERE user_id = ? AND is_read = 1")->execute([$uid]);
        redirect($listBack, 'Read notifications cleared.');
    }

    if ($action === 'delete_one' && $id > 0) {
        $pdo->prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?")->execute([$id, $uid]);
        redirect($listBack, 'Notification removed.');
    }

    if ($action === 'clear_all') {
        $pdo->prepare("DELETE FROM notifications WHERE user_id = ?")->execute([$uid]);
        redirect('notifications.php', 'All notifications cleared.');
    }
}

// Opening the page is enough to catch up on anything already seen.
$pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0 AND created_at < NOW() - INTERVAL '7 days'")
    ->execute([$uid]);

$tabCountSt = $pdo->prepare(
    "SELECT COUNT(*) AS all_cnt,
            COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) AS unread_cnt,
            COALESCE(SUM(CASE WHEN kind = 'booking' THEN 1 ELSE 0 END), 0) AS booking_cnt,
            COALESCE(SUM(CASE WHEN kind = 'payment' THEN 1 ELSE 0 END), 0) AS payment_cnt,
            COALESCE(SUM(CASE WHEN kind = 'review' THEN 1 ELSE 0 END), 0) AS review_cnt,
            COALESCE(SUM(CASE WHEN kind = 'complaint' THEN 1 ELSE 0 END), 0) AS complaint_cnt
       FROM notifications
      WHERE user_id = ?"
);
$tabCountSt->execute([$uid]);
$tabCounts = $tabCountSt->fetch() ?: [];
$unread = (int)($tabCounts['unread_cnt'] ?? 0);

$where = ['user_id = ?'];
$params = [$uid];
if ($filter === 'unread') {
    $where[] = 'is_read = 0';
} elseif ($filter !== 'all') {
    $where[] = 'kind = ?';
    $params[] = $filter;
}

$st = $pdo->prepare(
    "SELECT * FROM notifications
      WHERE " . implode(' AND ', $where) . "
      ORDER BY created_at DESC, id DESC
      LIMIT 100"
);
$st->execute($params);
$rows = $st->fetchAll();

$kindIcons = [
    'booking'   => '📅',
    'payment'   => '💳',
    'review'    => '⭐',
    'admin'     => '🛡️',
    'complaint' => '📣',
    'account'   => '🔔',
    'general'   => '🔔',
];

$page_title = 'Notifications';
include __DIR__ . '/includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Notifications</h1>
    <p class="text-muted-2 mb-0">
      <?= $unread > 0 ? e($unread) . ' unread' : 'You are all caught up' ?>
      <?php if ($rows): ?>· <?= count($rows) ?> in the last 100<?php endif; ?>
    </p>
  </div>
  <div class="d-flex flex-wrap gap-2">
    <form method="post">
      <?= csrf_field() ?>
      <button class="btn btn-outline-secondary btn-sm" name="action" value="read_all"<?= $unread === 0 ? ' disabled' : '' ?>>
        Mark all read
      </button>
    </form>
    <form method="post" data-confirm="Remove all already-read notifications?">
      <?= csrf_field() ?>
      <button class="btn btn-outline-secondary btn-sm" name="action" value="clear"<?= (int)($tabCounts['all_cnt'] ?? 0) - $unread <= 0 ? ' disabled' : '' ?>>
        Clear read
      </button>
    </form>
    <form method="post" data-confirm="Delete every notification? This cannot be undone.">
      <?= csrf_field() ?>
      <button class="btn btn-outline-danger btn-sm" name="action" value="clear_all"<?= (int)($tabCounts['all_cnt'] ?? 0) === 0 ? ' disabled' : '' ?>>
        Clear all
      </button>
    </form>
  </div>
</div>

<?php
$filterTabs = [
    'all'       => ['All',       (int)($tabCounts['all_cnt'] ?? 0)],
    'unread'    => ['Unread',    $unread],
    'booking'   => ['Bookings',  (int)($tabCounts['booking_cnt'] ?? 0)],
    'payment'   => ['Payments',  (int)($tabCounts['payment_cnt'] ?? 0)],
    'review'    => ['Reviews',   (int)($tabCounts['review_cnt'] ?? 0)],
    'complaint' => ['Disputes',  (int)($tabCounts['complaint_cnt'] ?? 0)],
];
?>
<div class="chip-row mb-3">
  <?php foreach ($filterTabs as $tabKey => [$tabLabel, $tabCount]): ?>
    <a class="badge-filter<?= $filter === $tabKey ? ' active' : '' ?>"
       href="<?= e(base_url('notifications.php' . ($tabKey !== 'all' ? '?filter=' . $tabKey : ''))) ?>">
      <?= e($tabLabel) ?> (<?= $tabCount ?>)
    </a>
  <?php endforeach; ?>
</div>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">🔔</div>
      <h5><?= $filter === 'all' ? 'No notifications yet' : 'No matching notifications' ?></h5>
      <p><?= $filter === 'all' ? 'Booking updates, payments and admin replies will show up here.' : 'Nothing under this category right now.' ?></p>
      <a class="btn btn-primary" href="<?= e(base_url($filter === 'all' ? 'services.php' : 'notifications.php')) ?>">
        <?= $filter === 'all' ? 'Browse services' : 'Show all notifications' ?>
      </a>
    </div>
  </div>
<?php else: ?>
  <div class="d-grid gap-2">
    <?php foreach ($rows as $n): ?>
      <?php $icon = $kindIcons[$n['kind']] ?? $kindIcons['general']; ?>
      <div class="card p-3 <?= $n['is_read'] ? '' : 'border-primary-subtle bg-brand-subtle' ?>">
        <div class="d-flex gap-3 align-items-start">
          <span class="stat-icon bg-<?= $n['is_read'] ? 'light' : 'primary' ?>-subtle"><?= e($icon) ?></span>
          <div class="flex-grow-1 min-w-0">
            <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap">
              <div class="fw-semibold"><?= e($n['title']) ?></div>
              <div class="small text-muted-2 text-nowrap"><?= e(time_ago($n['created_at'])) ?></div>
            </div>
            <?php if ($n['message']): ?>
              <div class="small text-muted-2"><?= e($n['message']) ?></div>
            <?php endif; ?>
            <div class="d-flex gap-2 align-items-center mt-2">
              <?php if ($n['link']): ?>
                <form method="post" class="d-inline">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$n['id'] ?>">
                  <button class="btn btn-sm btn-<?= $n['is_read'] ? 'outline-secondary' : 'primary' ?>" name="action" value="read_one">
                    <?= $n['is_read'] ? 'View' : 'Mark read &amp; view' ?>
                  </button>
                </form>
              <?php elseif (!$n['is_read']): ?>
                <form method="post" class="d-inline">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$n['id'] ?>">
                  <button class="btn btn-sm btn-outline-secondary" name="action" value="read_one">Mark as read</button>
                </form>
              <?php endif; ?>
              <?php if ($n['is_read']): ?>
                <form method="post" class="d-inline" data-confirm="Delete this notification?">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$n['id'] ?>">
                  <button class="btn btn-sm btn-link text-danger p-0 ms-1" name="action" value="delete_one">Remove</button>
                </form>
              <?php endif; ?>
            </div>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<?php include __DIR__ . '/includes/footer.php'; ?>
