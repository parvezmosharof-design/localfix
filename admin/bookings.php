<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$error = '';

if (is_post()) {
    csrf_check();
    $action = post('action');
    $id     = (int)post('id');
    $to     = post('to_status');

    // Forms post to the current URL, so the filters survive in $_GET,
    // or redirect back to the booking detail page when requested.
    $back = static function (array $override = []) use ($id): string {
        if ($id > 0 && post('from_detail') === '1') {
            return 'booking.php?id=' . $id;
        }
        $params = array_merge($_GET, $override);
        unset($params['page']);
        return 'admin/bookings.php' . ($params ? '?' . http_build_query($params) : '');
    };

    $st = $pdo->prepare("SELECT id, status, customer_id, provider_id, payment_status FROM bookings WHERE id = ?");
    $st->execute([$id]);
    $b = $st->fetch();

    if (!$b) {
        flash('danger', 'That booking could not be found.');
        redirect('admin/bookings.php');
    }

    if ($action === 'status') {
        if (!in_array($to, BOOKING_STATUSES, true)) {
            flash('danger', 'Invalid status.');
        } elseif (!can_transition($b['status'], $to)) {
            flash('danger', 'A booking that is ' . label($b['status']) . ' cannot be moved to ' . label($to) . '.');
        } else {
            $sets = ['status = ?'];
            $vals = [$to];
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
                $vals[] = 'Cancelled by LocalFix support';
            }
            if ($to === 'confirmed') {
                $sets[] = 'provider_note = ?';
                $vals[] = 'Confirmed by LocalFix support';
            }
            $vals[] = $id;
            $vals[] = $b['status'];
            $update = $pdo->prepare(
                "UPDATE bookings SET " . implode(', ', $sets) . " WHERE id = ? AND status = ?"
            );
            $update->execute($vals);
            if ($update->rowCount() !== 1) {
                flash('warning', 'This booking changed while you were updating it. Review its current status and try again.');
                redirect($back());
            }

            notify((int)$b['customer_id'], 'Booking updated by support',
                'Booking #' . $id . ' is now ' . label($to) . '.', 'booking.php?id=' . $id, 'booking');
            $provUser = $pdo->prepare("SELECT user_id FROM provider_profiles WHERE id = ?");
            $provUser->execute([(int)$b['provider_id']]);
            if ($uid = $provUser->fetchColumn()) {
                notify((int)$uid, 'Booking updated by support',
                    'Booking #' . $id . ' is now ' . label($to) . '.', 'provider/bookings.php', 'booking');
            }

            flash('success', 'Booking #' . $id . ' is now ' . label($to) . '.');
        }
        redirect($back());
    }

    if ($action === 'note') {
        $note = mb_substr(post('provider_note'), 0, 255);
        $pdo->prepare("UPDATE bookings SET provider_note = ? WHERE id = ?")->execute([$note, $id]);
        flash('success', 'Note saved on booking #' . $id . '.');
        redirect($back());
    }

    if ($action === 'refund') {
        try {
            $pdo->beginTransaction();
            $lock = $pdo->prepare("SELECT payment_status FROM bookings WHERE id = ? FOR UPDATE");
            $lock->execute([$id]);
            $lockedBooking = $lock->fetch();
            if (!$lockedBooking || $lockedBooking['payment_status'] !== 'paid') {
                $pdo->rollBack();
                flash('danger', 'This booking has no payment available to refund.');
                redirect($back());
            }

            $ref = 'RF-' . strtoupper(bin2hex(random_bytes(4)));
            $paymentUpdate = $pdo->prepare(
                "UPDATE payments SET status = 'refunded', refund_ref = ?
                  WHERE booking_id = ? AND status = 'paid'"
            );
            $paymentUpdate->execute([$ref, $id]);
            if ($paymentUpdate->rowCount() === 0) {
                $pdo->rollBack();
                flash('danger', 'No paid payment record was found for this booking.');
                redirect($back());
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
                'A refund has been issued for booking #' . $id . '. Reference ' . $ref . '.',
                'customer/receipt.php?booking=' . $id, 'payment');
            $pdo->commit();
            flash('success', 'Refund ' . $ref . ' issued for booking #' . $id . '.');
        } catch (Throwable $ex) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            handle_exception($ex, 'refund');
            flash('danger', 'The refund could not be completed. Please try again.');
        }
        redirect($back());
    }

    redirect($back());
}

$status = query('status');
$payment = query('payment');
$q = query('q');

$where  = [];
$params = [];
if (in_array($status, BOOKING_STATUSES, true)) {
    $where[]  = 'b.status = ?';
    $params[] = $status;
}
if (in_array($payment, ['unpaid', 'paid', 'refunded'], true)) {
    $where[]  = 'b.payment_status = ?';
    $params[] = $payment;
}
if ($q !== '') {
    $like = '%' . like_escape($q) . '%';
    $where[] = '(s.name ILIKE ? OR cu.name ILIKE ? OR pu.name ILIKE ? OR b.address ILIKE ? OR CAST(b.id AS TEXT) = ?)';
    array_push($params, $like, $like, $like, $like, $q);
}
$whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

$from = " FROM bookings b
          JOIN services s           ON s.id = b.service_id
          JOIN users cu             ON cu.id = b.customer_id
          JOIN provider_profiles pp ON pp.id = b.provider_id
          JOIN users pu             ON pu.id = pp.user_id ";

$countSt = $pdo->prepare("SELECT COUNT(*) " . $from . $whereSql);
$countSt->execute($params);
$p = paginate((int)$countSt->fetchColumn(), 20);

$st = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, cu.name AS customer_name, cu.phone AS customer_phone,
            pp.id AS provider_profile_id, pp.verification_status AS provider_verification_status,
            pu.name AS provider_name, pu.phone AS provider_phone,
            pu.status AS provider_user_status, pu.role AS provider_role,
            (SELECT invoice_no FROM payments pay WHERE pay.booking_id = b.id ORDER BY pay.id DESC LIMIT 1) AS invoice_no,
            (SELECT COUNT(*) FROM complaints cp WHERE cp.booking_id = b.id) AS complaint_count,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       " . $from . $whereSql . "
      ORDER BY CASE b.status
                 WHEN 'pending' THEN 1
                 WHEN 'in_progress' THEN 2
                 WHEN 'confirmed' THEN 3
                 WHEN 'completed' THEN 4
                 WHEN 'rejected' THEN 5
                 WHEN 'cancelled' THEN 6
                 ELSE 7
               END,
               b.booking_date DESC, b.booking_time
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$st->execute($params);
$rows = $st->fetchAll();

$page_title = 'Bookings';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Bookings']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Bookings</h1>
    <p class="text-muted-2 mb-0">Every booking on the platform, with the tools to fix edge cases.</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<form method="get" class="filter-bar mb-3">
  <div class="row g-2 align-items-end">
    <div class="col-12 col-lg-4">
      <label class="form-label" for="q">Search</label>
      <input id="q" name="q" class="form-control" value="<?= e($q) ?>" placeholder="Booking #, service, customer, provider or address">
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="status">Status</label>
      <select id="status" name="status" class="form-select" data-auto-submit>
        <option value="">All statuses</option>
        <?php foreach (BOOKING_STATUSES as $s): ?>
          <option value="<?= e($s) ?>"<?= $status === $s ? ' selected' : '' ?>><?= e(label($s)) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-6 col-lg-2">
      <label class="form-label" for="payment">Payment</label>
      <select id="payment" name="payment" class="form-select" data-auto-submit>
        <option value="">Any payment</option>
        <?php foreach (['unpaid' => 'Unpaid', 'paid' => 'Paid', 'refunded' => 'Refunded'] as $k => $lbl): ?>
          <option value="<?= e($k) ?>"<?= $payment === $k ? ' selected' : '' ?>><?= e($lbl) ?></option>
        <?php endforeach; ?>
      </select>
    </div>
    <div class="col-12 col-lg-4 d-flex gap-2">
      <button class="btn btn-primary flex-grow-1" type="submit">Search</button>
      <?php if ($q !== '' || $status !== '' || $payment !== ''): ?>
        <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/bookings.php')) ?>">Reset</a>
      <?php endif; ?>
    </div>
  </div>
</form>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">📅</div>
      <h5>No bookings match your filters</h5>
      <p>Try clearing the filters to see the full booking history.</p>
      <a class="btn btn-primary" href="<?= e(base_url('admin/bookings.php')) ?>">Clear filters</a>
    </div>
  </div>
<?php else: ?>
  <div class="card">
    <div class="table-responsive">
      <table class="table">
        <thead>
          <tr><th>#</th><th>Service</th><th>Customer</th><th>Provider</th><th>When</th><th>Amount</th><th>Status</th><th class="text-end">Manage</th></tr>
        </thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <?php $t = provider_transitions()[$r['status']] ?? []; ?>
            <tr>
              <td>
                <a class="fw-semibold" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">#<?= (int)$r['id'] ?></a>
                <?php if ((int)$r['complaint_count'] > 0): ?>
                  <div><a class="small text-danger" href="<?= e(base_url('admin/complaints.php?filter=all')) ?>">⚠ complaint</a></div>
                <?php endif; ?>
              </td>
              <td class="small"><?= e($r['service_name']) ?></td>
              <td class="small">
                <?= e($r['customer_name']) ?>
                <div class="text-muted-2"><?= e($r['customer_phone'] ?: '') ?></div>
              </td>
              <td class="small">
                <?php if ($r['provider_verification_status'] === 'verified' && $r['provider_user_status'] === 'active'
                    && $r['provider_role'] === 'provider'): ?>
                  <a href="<?= e(base_url('provider.php?id=' . (int)$r['provider_profile_id'])) ?>"><?= e($r['provider_name']) ?></a>
                <?php else: ?>
                  <?= e($r['provider_name']) ?>
                <?php endif; ?>
                <div class="text-muted-2"><?= e($r['provider_phone'] ?: '') ?></div>
              </td>
              <td class="small">
                <?= e(nice_date($r['booking_date'], 'd M Y')) ?>
                <div class="text-muted-2"><?= e(nice_time($r['booking_time'])) ?></div>
              </td>
              <td class="small">
                <span class="fw-semibold"><?= e(money($r['estimated_price'])) ?></span>
                <div><?= payment_status_badge($r['payment_status']) ?></div>
                <?php if ($r['invoice_no']): ?>
                  <div class="text-muted-2"><?= e($r['invoice_no']) ?></div>
                <?php endif; ?>
              </td>
              <td><?= booking_status_badge($r['status'], !empty($r['has_dispute'])) ?></td>
              <td class="text-end">
                <div class="dropdown">
                  <button class="btn btn-sm btn-outline-secondary dropdown-toggle" data-bs-toggle="dropdown" aria-expanded="false">
                    Actions
                  </button>
                  <ul class="dropdown-menu dropdown-menu-end">
                    <li>
                      <a class="dropdown-item" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">View details</a>
                    </li>
                    <?php foreach ($t as $to): ?>
                      <li>
                        <form method="post">
                          <?= csrf_field() ?>
                          <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                          <input type="hidden" name="to_status" value="<?= e($to) ?>">
                          <button class="dropdown-item" name="action" value="status">
                            Set <?= e(label($to)) ?>
                          </button>
                        </form>
                      </li>
                    <?php endforeach; ?>
                    <?php if ($r['payment_status'] === 'paid'): ?>
                      <li><hr class="dropdown-divider"></li>
                      <li>
                        <form method="post" data-confirm="Refund <?= e(money($r['estimated_price'])) ?> for booking #<?= (int)$r['id'] ?>?">
                          <?= csrf_field() ?>
                          <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                          <button class="dropdown-item text-danger" name="action" value="refund">Refund payment</button>
                        </form>
                      </li>
                    <?php endif; ?>
                  </ul>
                </div>
              </td>
            </tr>
            <tr class="table-light">
              <td colspan="8" class="py-2">
                <form method="post" class="row g-2 align-items-center">
                  <?= csrf_field() ?>
                  <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                  <div class="col-12 col-md-8">
                    <input class="form-control form-control-sm" name="provider_note" maxlength="255"
                           value="<?= e($r['provider_note'] ?: '') ?>" placeholder="Support note visible to both parties">
                  </div>
                  <div class="col-12 col-md-4 d-flex gap-2">
                    <button class="btn btn-sm btn-outline-primary" name="action" value="note">Save note</button>
                    <span class="small text-muted-2 align-self-center">
                      <?= e($r['address']) ?>
                    </span>
                  </div>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>

  <?= render_pagination($p, 'admin/bookings.php') ?>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
