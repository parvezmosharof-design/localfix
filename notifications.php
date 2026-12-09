<?php
require __DIR__ . '/config/database.php';
require_login();

$uid = (int)current_user()['id'];

if (is_post()) {
    csrf_check();
    $action = post('action');
    $id     = (int)post('id');

    if ($action === 'read_one' && $id > 0) {
        $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?")->execute([$id, $uid]);
        $link = $pdo->prepare("SELECT link FROM notifications WHERE id = ? AND user_id = ?");
        $link->execute([$id, $uid]);
        $target = $link->fetchColumn();
        if ($target) {
            redirect($target);
        }
        redirect('notifications.php');
    }

    if ($action === 'read_all') {
        $pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0")->execute([$uid]);
        redirect('notifications.php', 'All notifications marked as read.');
    }

    if ($action === 'clear') {
        $pdo->prepare("DELETE FROM notifications WHERE user_id = ? AND is_read = 1")->execute([$uid]);
        redirect('notifications.php', 'Read notifications cleared.');
    }

    if ($action === 'delete_one' && $id > 0) {
        $pdo->prepare("DELETE FROM notifications WHERE id = ? AND user_id = ?")->execute([$id, $uid]);
        redirect('notifications.php', 'Notification removed.');
    }

    if ($action === 'clear_all') {
        $pdo->prepare("DELETE FROM notifications WHERE user_id = ?")->execute([$uid]);
        redirect('notifications.php', 'All notifications cleared.');
    }
}

// Opening the page is enough to catch up on anything already seen.
$pdo->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0 AND created_at < NOW() - INTERVAL '7 days'")
    ->execute([$uid]);

$st = $pdo->prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 100");
$st->execute([$uid]);
$rows = $st->fetchAll();

$unread = 0;
foreach ($rows as $r) {
    if (!$r['is_read']) {
        $unread++;
    }
}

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
  <div class="d-flex gap-2">
    <form method="post">
      <?= csrf_field() ?>
      <button class="btn btn-outline-secondary btn-sm" name="action" value="read_all"<?= $unread === 0 ? ' disabled' : '' ?>>
        Mark all read
      </button>
    </form>
    <form method="post" data-confirm="Delete every notification? This cannot be undone.">
      <?= csrf_field() ?>
      <button class="btn btn-outline-danger btn-sm" name="action" value="clear_all"<?= !$rows ? ' disabled' : '' ?>>
        Clear all
      </button>
    </form>
  </div>
</div>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">🔔</div>
      <h5>No notifications yet</h5>
      <p>Booking updates, payments and admin replies will show up here.</p>
      <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">Browse services</a>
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
