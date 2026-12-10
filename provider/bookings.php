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
    "SELECT b.*, s.name AS service_name, s.duration_minutes,
            u.name AS customer_name, u.phone AS customer_phone,
            (r.id IS NOT NULL) AS reviewed,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s        ON s.id = b.service_id
       JOIN users u           ON u.id = b.customer_id
       LEFT JOIN reviews r    ON r.booking_id = b.id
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
    <?php foreach ($rows as $r): ?>
      <?php
      $actions = [
          'pending'     => [['confirmed', 'Accept', 'success', ''], ['rejected', 'Decline', 'outline-danger', 'Decline this request? The customer will be notified.'], ['cancelled', 'Cancel', 'outline-secondary', 'Cancel this booking?']],
          'confirmed'   => [['in_progress', 'Start work', 'primary', ''], ['cancelled', 'Cancel', 'outline-secondary', 'Cancel this booking?']],
          'in_progress' => [['completed', 'Mark completed', 'success', '']],
      ][$r['status']] ?? [];
      ?>
      <div class="card p-3 p-lg-4">
        <div class="row g-3">
          <div class="col-lg-8">
            <div class="d-flex gap-3 align-items-start flex-wrap">
              <?= avatar($r['customer_name'], 'lg') ?>
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
                  <span class="fw-semibold"><?= e($r['service_name']) ?></span>
                  <?= booking_status_badge($r['status'], !empty($r['has_dispute'])) ?>
                  <?= payment_status_badge($r['payment_status']) ?>
                </div>
                <div class="small text-muted-2">
                  Booking #<?= (int)$r['id'] ?> · <?= e($r['customer_name']) ?>
                  · <?= e(nice_date($r['booking_date'], 'D, d M Y')) ?> at <?= e(nice_time($r['booking_time'])) ?>
                  · about <?= (int)$r['duration_minutes'] ?> min
                </div>
                <div class="small mt-1 fw-semibold"><?= e(money($r['estimated_price'])) ?></div>

                <div class="small text-muted-2 mt-2">
                  <?php if (in_array($r['status'], ['confirmed', 'in_progress', 'completed'], true)): ?>
                    📍 <?= e($r['address']) ?>
                  <?php else: ?>
                    📍 Full address and map are available after accepting the booking.
                  <?php endif; ?>
                </div>
                <?php if ($r['problem_description']): ?>
                  <div class="small mt-1"><b>Reported:</b> <?= e(excerpt($r['problem_description'], 160)) ?></div>
                <?php endif; ?>
                <?php if ($r['provider_note']): ?>
                  <div class="small text-muted-2 mt-1 fst-italic">Your note: <?= e($r['provider_note']) ?></div>
                <?php endif; ?>
                <?php if ($r['cancel_reason']): ?>
                  <div class="small text-danger mt-1">Reason: <?= e($r['cancel_reason']) ?></div>
                <?php endif; ?>
                <div class="mt-2"><?= render_booking_stepper($r, !empty($r['has_dispute']), true) ?></div>
              </div>
            </div>
          </div>

          <div class="col-lg-4">
            <div class="d-flex flex-wrap gap-2 justify-content-lg-end mb-2">
              <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">
                Full details
              </a>
              <?php if ($r['customer_phone']): ?>
                <a class="btn btn-sm btn-outline-secondary" href="tel:<?= e($r['customer_phone']) ?>">📞 Call</a>
              <?php endif; ?>
            </div>

            <?php if ($actions): ?>
              <form method="post" class="d-flex flex-wrap gap-2 justify-content-lg-end">
                <?= csrf_field() ?>
                <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                <input class="form-control form-control-sm mb-2" name="provider_note" maxlength="255"
                       placeholder="Optional note for the customer" style="max-width:100%">
                <?php foreach ($actions as [$to, $label, $color, $confirm]): ?>
                  <button class="btn btn-sm btn-<?= e($color) ?>" name="to_status" value="<?= e($to) ?>"
                          <?= $confirm ? 'data-confirm="' . e($confirm) . '"' : '' ?>><?= e($label) ?></button>
                <?php endforeach; ?>
              </form>
            <?php endif; ?>

            <div class="d-flex flex-wrap gap-2 justify-content-lg-end mt-2">
              <?php if ($r['status'] === 'completed' && $r['payment_status'] === 'paid'): ?>
                <form method="post" data-confirm="Refund <?= e(money($r['estimated_price'])) ?> to the customer for booking #<?= (int)$r['id'] ?>?">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <button class="btn btn-sm btn-outline-secondary" name="action" value="refund">Refund payment</button>
                </form>
              <?php endif; ?>
              <?php if ($r['status'] === 'completed' && $r['payment_status'] === 'unpaid'): ?>
                <span class="small text-warning-emphasis align-self-center">Awaiting customer payment</span>
              <?php endif; ?>
              <?php if ($r['status'] === 'completed' && $r['reviewed']): ?>
                <span class="small text-muted-2 align-self-center">Reviewed</span>
              <?php endif; ?>
            </div>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
