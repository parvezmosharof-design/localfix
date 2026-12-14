<?php
require __DIR__ . '/../config/database.php';
require_role('provider');

$uid = (int)current_user()['id'];

$pp = $pdo->prepare("SELECT * FROM provider_profiles WHERE user_id = ?");
$pp->execute([$uid]);
$profile = $pp->fetch();
if (!$profile) {
    $pdo->prepare("INSERT INTO provider_profiles (user_id, bio) VALUES (?,'New provider on LocalFix')")->execute([$uid]);
    $pp->execute([$uid]);
    $profile = $pp->fetch();
}
$pid = (int)$profile['id'];

// ------------------------------------------------------------- actions --
if (is_post()) {
    csrf_check();
    $action = post('action');
    $id     = (int)post('id');
    $to     = post('to_status');
    $fromDetail    = ($action === 'from_detail' || post('from_detail') === '1');
    $fromDashboard = post('from_dashboard') === '1';
    $returnTo      = ($id > 0 && $fromDetail) ? ('booking.php?id=' . $id) : ($fromDashboard ? 'provider/index.php' : 'provider/bookings.php');

    $own = $pdo->prepare("SELECT id, status, customer_id, payment_status, estimated_price FROM bookings WHERE id = ? AND provider_id = ?");
    $own->execute([$id, $pid]);
    $b = $own->fetch();

    if (!$b) {
        flash('danger', 'That booking could not be found on your account.');
        redirect('provider/bookings.php');
    }

    // Status transitions, guarded by the shared state machine.
    if ($to !== '') {
        if (!in_array($to, BOOKING_STATUSES, true)) {
            flash('danger', 'Invalid booking status.');
            redirect($returnTo);
        }
        if (!can_transition($b['status'], $to)) {
            flash('danger', 'A booking that is ' . label($b['status']) . ' cannot be moved to ' . label($to) . '.');
            redirect($returnTo);
        }

        $note = mb_substr(post('provider_note') ?: '', 0, 255);
        $sets = ['status = ?'];
        $vals = [$to];
        if ($note !== '') {
            $sets[] = 'provider_note = ?';
            $vals[] = $note;
        }
        if ($to === 'confirmed' && localfix_column_exists('bookings', 'accepted_at')) {
            $sets[] = 'accepted_at = COALESCE(accepted_at, NOW())';
        }
        if ($to === 'in_progress' && localfix_column_exists('bookings', 'started_at')) {
            $sets[] = 'started_at = COALESCE(started_at, NOW())';
        }
        if ($to === 'completed') {
            $sets[] = 'completed_at = COALESCE(completed_at, NOW())';
        }
        if (in_array($to, ['cancelled', 'rejected'], true) && localfix_column_exists('bookings', 'cancelled_at')) {
            $sets[] = 'cancelled_at = COALESCE(cancelled_at, NOW())';
        }
        if ($to === 'cancelled') {
            $sets[] = 'cancel_reason = ?';
            $vals[] = $note !== '' ? $note : 'Cancelled by provider';
        }
        $vals[] = $id;
        $vals[] = $pid;
        $vals[] = $b['status'];

        $update = $pdo->prepare(
            "UPDATE bookings SET " . implode(', ', $sets) . " WHERE id = ? AND provider_id = ? AND status = ?"
        );
        $update->execute($vals);
        if ($update->rowCount() !== 1) {
            flash('warning', 'This booking changed while you were updating it. Review its current status and try again.');
            redirect($returnTo);
        }

        $titles = [
            'confirmed'   => 'Booking confirmed',
            'rejected'    => 'Booking declined',
            'in_progress' => 'Work started',
            'completed'   => 'Job completed',
            'cancelled'   => 'Booking cancelled',
        ];
        $message = "Booking #$id ($to) - " . label($to) . '.';
        if ($note !== '' && $to !== 'cancelled') {
            $message .= ' Note: ' . $note;
        }
        if ($to === 'completed' && $b['payment_status'] === 'unpaid') {
            $message .= ' Payment of ' . money($b['estimated_price']) . ' is now due.';
        }
        notify((int)$b['customer_id'], $titles[$to] ?? 'Booking updated', $message,
            'booking.php?id=' . $id, 'booking');

        // A completed job is a good moment to ask for a rating.
        if ($to === 'completed') {
            notify((int)$b['customer_id'], 'Rate your recent service',
                'How did the ' . 'job' . ' go? Your feedback helps other customers and keeps ratings honest.',
                'booking.php?id=' . $id, 'review');
        }

        redirect($returnTo, 'Booking #' . $id . ' is now ' . label($to) . '.');
    }

    // Refund a paid booking back to the customer.
    if ($action === 'refund') {
        try {
            $pdo->beginTransaction();

            $lock = $pdo->prepare("SELECT payment_status FROM bookings WHERE id = ? AND provider_id = ? FOR UPDATE");
            $lock->execute([$id, $pid]);
            $lockedBooking = $lock->fetch();
            if (!$lockedBooking || $lockedBooking['payment_status'] !== 'paid') {
                $pdo->rollBack();
                flash('danger', 'This booking has no payment available to refund.');
                redirect($returnTo);
            }

            $paymentUpdate = $pdo->prepare(
                "UPDATE payments SET status = 'refunded', refund_ref = ?
                  WHERE booking_id = ? AND status = 'paid'"
            );
            $paymentUpdate->execute(['RF-' . strtoupper(bin2hex(random_bytes(4))), $id]);
            if ($paymentUpdate->rowCount() === 0) {
                $pdo->rollBack();
                flash('danger', 'No paid payment record was found for this booking.');
                redirect($returnTo);
            }

            $bookingUpdate = $pdo->prepare(
                "UPDATE bookings SET payment_status = 'refunded'
                  WHERE id = ? AND payment_status = 'paid'"
            );
            $bookingUpdate->execute([$id]);
            if ($bookingUpdate->rowCount() !== 1) {
                throw new RuntimeException('Booking payment state changed during refund.');
            }

            notify((int)$b['customer_id'], 'Payment refunded',
                money($b['estimated_price']) . ' for booking #' . $id . ' has been refunded to you.',
                'customer/receipt.php?booking=' . $id, 'payment');

            $pdo->commit();
            redirect($returnTo, 'Refund issued for booking #' . $id . '.');
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            handle_exception($ex, 'refund');
            flash('danger', 'The refund could not be completed. Please try again.');
            redirect($returnTo);
        }
    }

    redirect($returnTo);
}

// -------------------------------------------------------------- filters --
$filter = query('filter', 'all');
$groups = [
    'all'       => ['All bookings', '', ''],
    'pending'   => ['New requests', "b.status = 'pending'", ''],
    'active'    => ['Confirmed & in progress', "b.status IN ('confirmed','in_progress')", ''],
    'upcoming'  => ['Upcoming', "b.status IN ('pending','confirmed')", 'b.booking_date >= CURRENT_DATE'],
    'completed' => ['Completed', "b.status = 'completed'", ''],
    'unpaid'    => ['Awaiting payment', "b.payment_status = 'unpaid'", "b.status IN ('confirmed','in_progress','completed')"],
];
if (!isset($groups[$filter])) {
    $filter = 'all';
}
[$filterLabel, $statusSql, $extraSql] = $groups[$filter];

$where  = ['b.provider_id = ?'];
$params = [$pid];
if ($statusSql !== '') {
    $where[] = $statusSql;
}
if ($extraSql !== '') {
    $where[] = $extraSql;
}
$whereSql = implode(' AND ', $where);

$cntSt = $pdo->prepare(
    "SELECT COUNT(*) AS all_cnt,
            COALESCE(SUM(CASE WHEN b.status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_cnt,
            COALESCE(SUM(CASE WHEN b.status IN ('confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS active_cnt,
            COALESCE(SUM(CASE WHEN b.status IN ('pending','confirmed') AND b.booking_date >= CURRENT_DATE THEN 1 ELSE 0 END), 0) AS upcoming_cnt,
            COALESCE(SUM(CASE WHEN b.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_cnt,
            COALESCE(SUM(CASE WHEN b.payment_status = 'unpaid' AND b.status IN ('confirmed','in_progress','completed') THEN 1 ELSE 0 END), 0) AS unpaid_cnt
       FROM bookings b
      WHERE b.provider_id = ?"
);
$cntSt->execute([$pid]);
$cRow = $cntSt->fetch() ?: [];
$counts = [
    'all'       => (int)($cRow['all_cnt'] ?? 0),
    'pending'   => (int)($cRow['pending_cnt'] ?? 0),
    'active'    => (int)($cRow['active_cnt'] ?? 0),
    'upcoming'  => (int)($cRow['upcoming_cnt'] ?? 0),
    'completed' => (int)($cRow['completed_cnt'] ?? 0),
    'unpaid'    => (int)($cRow['unpaid_cnt'] ?? 0),
];

$st = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, COALESCE(c.icon, '') AS service_icon, s.duration_minutes,
            c.name AS category_name,
            u.name AS customer_name, u.phone AS customer_phone,
            (r.id IS NOT NULL) AS reviewed,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN service_categories c ON c.id = s.category_id
       JOIN users u              ON u.id = b.customer_id
       LEFT JOIN reviews r       ON r.booking_id = b.id
      WHERE $whereSql
      ORDER BY CASE b.status
                 WHEN 'pending' THEN 1
                 WHEN 'in_progress' THEN 2
                 WHEN 'confirmed' THEN 3
                 WHEN 'completed' THEN 4
                 WHEN 'rejected' THEN 5
                 WHEN 'cancelled' THEN 6
                 ELSE 7
               END,
               b.booking_date, b.booking_time"
);
$st->execute($params);
$rows = $st->fetchAll();

$page_title = 'Manage Bookings';
$breadcrumbs = [['label' => 'Dashboard', 'url' => base_url('provider/index.php')], ['label' => 'Bookings']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Manage bookings</h1>
    <p class="text-muted-2 mb-0"><?= e($counts['all']) ?> booking<?= $counts['all'] === 1 ? '' : 's' ?> in total</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('provider/index.php')) ?>">← Dashboard</a>
</div>

<?php if ($profile['verification_status'] !== 'verified'): ?>
  <div class="alert alert-warning">
    Your account is <?= e($profile['verification_status']) ?>, so customers cannot book you yet.
    <a href="<?= e(base_url('profile.php')) ?>">Complete your profile</a> so we can verify you.
  </div>
<?php endif; ?>

<ul class="nav nav-pills flex-wrap gap-1 mb-3">
  <?php foreach ($groups as $key => [$label, $_]): ?>
    <li class="nav-item">
      <a class="nav-link<?= $filter === $key ? ' active' : '' ?>"
         href="<?= e(base_url('provider/bookings.php?filter=' . $key)) ?>">
        <?= e($label) ?> <span class="badge bg-light text-dark ms-1"><?= (int)$counts[$key] ?></span>
      </a>
    </li>
  <?php endforeach; ?>
</ul>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">📋</div>
      <h5><?= $filter === 'all' ? 'No bookings yet' : 'Nothing in “' . e($filterLabel) . '”' ?></h5>
      <p>
        <?= $filter === 'all'
            ? 'Once you are verified and customers start booking your services, requests land here.'
            : 'Try another tab to see the rest of your booking history.' ?>
      </p>
      <a class="btn btn-outline-secondary" href="<?= e(base_url('provider/bookings.php')) ?>">Show all bookings</a>
    </div>
  </div>
<?php else: ?>
  <div class="d-grid gap-3">
    <?php foreach ($rows as $r):
      $catTheme  = lf_category_theme((string)($r['category_name'] ?? ''), (string)($r['service_icon'] ?? '🔧'));
      $telDigits = preg_replace('/[^+\d]/', '', (string)($r['customer_phone'] ?? ''));
      $isIncoming = $r['status'] === 'pending';
      $isActive   = in_array($r['status'], ['confirmed', 'in_progress'], true);
    ?>
      <div class="lf-job-card<?= $isIncoming ? ' is-incoming' : ($isActive ? ' is-active' : '') ?>">
        <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
          <div class="d-flex align-items-start gap-2 min-w-0">
            <span class="lf-cat-badge" style="background:<?= e($catTheme['bg']) ?>;color:<?= e($catTheme['fg']) ?>;border-color:<?= e($catTheme['border']) ?>">
              <?= e($r['service_icon'] ?: '🔧') ?>
            </span>
            <div class="min-w-0">
              <div class="d-flex align-items-center gap-2 flex-wrap">
                <a class="fw-bold text-decoration-none" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">
                  <?= e($r['service_name']) ?>
                </a>
                <?= booking_status_badge($r['status'], !empty($r['has_dispute'])) ?>
                <?= payment_status_badge($r['payment_status']) ?>
              </div>
              <div class="small text-muted-2 mt-1">
                👤 <?= e($r['customer_name']) ?> · 🕒 <?= e(nice_date($r['booking_date'], 'D, d M')) ?> · <?= e(nice_time($r['booking_time'])) ?>
              </div>
            </div>
          </div>
          <span class="lf-price-pill flex-shrink-0"><?= e(money($r['estimated_price'])) ?></span>
        </div>

        <div class="mb-3"><?= render_booking_stepper($r, !empty($r['has_dispute']), true) ?></div>

        <?php if ($r['status'] === 'pending'): ?>
          <div class="row g-2 mb-2">
            <div class="col-6">
              <form method="post">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                <button class="btn btn-success btn-touch w-100 fw-bold" name="to_status" value="confirmed">
                  ✓ <span data-i18n="Accept"><?= e(lf_t('Accept')) ?></span>
                </button>
              </form>
            </div>
            <div class="col-6">
              <form method="post" data-confirm="Decline this request? The customer will be notified.">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                <button class="btn btn-outline-danger btn-touch w-100 fw-bold" name="to_status" value="rejected">
                  ✕ <span data-i18n="Decline"><?= e(lf_t('Decline')) ?></span>
                </button>
              </form>
            </div>
          </div>
        <?php elseif ($r['status'] === 'confirmed'): ?>
          <form method="post" class="mb-2">
            <?= csrf_field() ?>
            <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
            <button class="btn btn-primary btn-touch w-100 fw-bold" name="to_status" value="in_progress">
              🚀 <span data-i18n="Start work"><?= e(lf_t('Start work')) ?></span>
            </button>
          </form>
        <?php elseif ($r['status'] === 'in_progress'): ?>
          <form method="post" class="mb-2">
            <?= csrf_field() ?>
            <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
            <button class="btn btn-success btn-touch w-100 fw-bold" name="to_status" value="completed">
              ✅ <span data-i18n="Mark Done"><?= e(lf_t('Mark Done')) ?></span>
            </button>
          </form>
        <?php endif; ?>

        <?php if ($isActive): ?>
          <div class="lf-action-grid mb-2">
            <?php if ($telDigits !== ''): ?>
              <a class="lf-action-tile is-call" href="tel:<?= e($telDigits) ?>">
                📞 <span data-i18n="Call"><?= e(lf_t('Call')) ?></span>
              </a>
            <?php else: ?>
              <a class="lf-action-tile is-call" href="<?= e(base_url('booking.php?id=' . (int)$r['id'] . '#inbox')) ?>">
                📞 <span data-i18n="Call"><?= e(lf_t('Call')) ?></span>
              </a>
            <?php endif; ?>
            <a class="lf-action-tile is-chat" href="<?= e(base_url('booking.php?id=' . (int)$r['id'] . '#inbox')) ?>">
              💬 <span data-i18n="Chat"><?= e(lf_t('Chat')) ?></span>
            </a>
            <a class="lf-action-tile is-map" href="<?= e(base_url('booking.php?id=' . (int)$r['id'] . '#live-map')) ?>">
              📍 <span data-i18n="Map"><?= e(lf_t('Map')) ?></span>
            </a>
          </div>
        <?php endif; ?>

        <details class="lf-more-details">
          <summary><span data-i18n="More details"><?= e(lf_t('More details')) ?></span> ▾</summary>
          <div class="pt-2 mt-2 border-top d-grid gap-2 small">
            <div class="text-muted-2">
              <b>#<?= (int)$r['id'] ?></b> · about <?= (int)$r['duration_minutes'] ?> min ·
              <?php if (in_array($r['status'], ['confirmed', 'in_progress', 'completed'], true)): ?>
                📍 <?= e($r['address']) ?>
              <?php else: ?>
                📍 Full address and map are available after accepting the booking.
              <?php endif; ?>
            </div>
            <?php if ($r['problem_description']): ?>
              <div><b>Reported:</b> <?= e(excerpt($r['problem_description'], 160)) ?></div>
            <?php endif; ?>
            <?php if ($r['provider_note']): ?>
              <div class="text-muted-2 fst-italic">Your note: <?= e($r['provider_note']) ?></div>
            <?php endif; ?>
            <?php if ($r['cancel_reason']): ?>
              <div class="text-danger">Reason: <?= e($r['cancel_reason']) ?></div>
            <?php endif; ?>

            <div class="d-flex flex-wrap gap-2 align-items-center pt-1">
              <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>" data-i18n="Full details">
                <?= e(lf_t('Full details')) ?>
              </a>
              <?php if (in_array($r['status'], ['pending', 'confirmed'], true)): ?>
                <form method="post" class="d-flex flex-wrap gap-2 align-items-center" data-confirm="Cancel this booking?">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <input class="form-control form-control-sm" name="provider_note" maxlength="255" placeholder="Optional note" style="max-width:180px">
                  <button class="btn btn-sm btn-outline-secondary" name="to_status" value="cancelled" data-i18n="Cancel"><?= e(lf_t('Cancel')) ?></button>
                </form>
              <?php endif; ?>
              <?php if ($r['status'] === 'completed' && $r['payment_status'] === 'paid'): ?>
                <form method="post" data-confirm="Refund <?= e(money($r['estimated_price'])) ?> to the customer for booking #<?= (int)$r['id'] ?>?">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <button class="btn btn-sm btn-outline-secondary" name="action" value="refund">Refund payment</button>
                </form>
              <?php endif; ?>
              <?php if ($r['status'] === 'completed' && $r['payment_status'] === 'unpaid'): ?>
                <span class="text-warning-emphasis">Awaiting customer payment</span>
              <?php elseif ($r['status'] === 'completed' && $r['reviewed']): ?>
                <span class="text-muted-2">Reviewed</span>
              <?php endif; ?>
            </div>
          </div>
        </details>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
