<?php
require __DIR__ . '/../config/database.php';
require_role('customer');

$uid = (int)current_user()['id'];

// ------------------------------------------------------------- actions --
if (is_post()) {
    csrf_check();
    $action     = post('action');
    $id         = (int)post('id');
    $fromDetail = post('from_detail') === '1';
    $returnTo   = ($id > 0 && $fromDetail) ? ('booking.php?id=' . $id) : 'customer/bookings.php';

    $own = $pdo->prepare(
        "SELECT b.id, b.status, b.payment_status, b.provider_id,
                (SELECT COUNT(*) FROM payments p WHERE p.booking_id = b.id) AS payment_count
           FROM bookings b WHERE b.id = ? AND b.customer_id = ?"
    );
    $own->execute([$id, $uid]);
    $b = $own->fetch();

    if (!$b) {
        flash('danger', 'That booking could not be found.');
        redirect('customer/bookings.php');
    }

    if ($action === 'cancel') {
        if (!customer_can_cancel($b['status'])) {
            flash('danger', 'This booking can no longer be cancelled. Please raise a complaint instead.');
        } else {
            $reason = mb_substr(post('cancel_reason') ?: 'Cancelled by customer', 0, 255);
            $cancelSql = "UPDATE bookings SET status = 'cancelled', cancel_reason = ?";
            if (localfix_column_exists('bookings', 'cancelled_at')) {
                $cancelSql .= ", cancelled_at = COALESCE(cancelled_at, NOW())";
            }
            $cancelSql .= " WHERE id = ? AND customer_id = ? AND status = ?";
            $cancel = $pdo->prepare($cancelSql);
            $cancel->execute([$reason, $id, $uid, $b['status']]);
            if ($cancel->rowCount() !== 1) {
                flash('warning', 'This booking changed while you were cancelling it. Review its latest status.');
                redirect($returnTo);
            }

            $pu = $pdo->prepare("SELECT user_id FROM provider_profiles WHERE id = ?");
            $pu->execute([(int)$b['provider_id']]);
            $providerUserId = (int)$pu->fetchColumn();
            if ($providerUserId) {
                notify($providerUserId, 'Booking cancelled',
                    "Booking #$id was cancelled by the customer. Reason: $reason",
                    'provider/bookings.php', 'booking');
            }
            notify($uid, 'Booking cancelled',
                "Booking #$id is now cancelled." . ($b['payment_status'] === 'paid' ? ' A refund is arranged by your provider.' : ''),
                "booking.php?id=$id", 'booking');

            $msg = 'Booking cancelled.';
            if ($b['payment_status'] === 'paid') {
                $msg .= ' You were charged, so your provider has been asked to arrange a refund.';
            }
            redirect($returnTo, $msg);
        }
    }

    if ($action === 'delete') {
        // Only fully closed, unpaid bookings can be removed from the list.
        if (!in_array($b['status'], ['rejected', 'cancelled'], true) || (int)$b['payment_count'] > 0) {
            flash('danger', 'Only declined or cancelled bookings with no payment history can be removed.');
        } else {
            $delete = $pdo->prepare(
                "DELETE FROM bookings
                  WHERE id = ? AND customer_id = ?
                    AND status IN ('rejected','cancelled')
                    AND NOT EXISTS (SELECT 1 FROM payments WHERE booking_id = bookings.id)"
            );
            $delete->execute([$id, $uid]);
            if ($delete->rowCount() === 1) {
                redirect('customer/bookings.php', 'Booking removed from your history.');
            }
            flash('danger', 'This booking has payment history and cannot be removed.');
        }
    }

    redirect($returnTo);
}

// -------------------------------------------------------------- filters --
$filter = query('filter', 'all');
$groups = [
    'all'       => ['All bookings', []],
    'pending'   => ['Awaiting reply', ['pending']],
    'active'    => ['In progress', ['confirmed', 'in_progress']],
    'completed' => ['Completed', ['completed']],
    'closed'    => ['Declined / cancelled', ['rejected', 'cancelled']],
];
if (!isset($groups[$filter])) {
    $filter = 'all';
}
[$filterLabel, $filterStatuses] = $groups[$filter];

$where  = ['b.customer_id = ?'];
$params = [$uid];
if ($filterStatuses) {
    $where[] = 'b.status IN (' . implode(',', array_fill(0, count($filterStatuses), '?')) . ')';
    array_push($params, ...$filterStatuses);
}
$whereSql = implode(' AND ', $where);

$cntSt = $pdo->prepare(
    "SELECT COUNT(*) AS all_cnt,
            COALESCE(SUM(CASE WHEN b.status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_cnt,
            COALESCE(SUM(CASE WHEN b.status IN ('confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS active_cnt,
            COALESCE(SUM(CASE WHEN b.status = 'completed' THEN 1 ELSE 0 END), 0) AS completed_cnt,
            COALESCE(SUM(CASE WHEN b.status IN ('rejected','cancelled') THEN 1 ELSE 0 END), 0) AS closed_cnt
       FROM bookings b
      WHERE b.customer_id = ?"
);
$cntSt->execute([$uid]);
$cRow = $cntSt->fetch() ?: [];
$counts = [
    'all'       => (int)($cRow['all_cnt'] ?? 0),
    'pending'   => (int)($cRow['pending_cnt'] ?? 0),
    'active'    => (int)($cRow['active_cnt'] ?? 0),
    'completed' => (int)($cRow['completed_cnt'] ?? 0),
    'closed'    => (int)($cRow['closed_cnt'] ?? 0),
];

$st = $pdo->prepare(
    "SELECT b.*,
            s.name AS service_name,
            u.name  AS provider_name,
            u.phone AS provider_phone,
            (r.id IS NOT NULL) AS reviewed,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s        ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u           ON u.id = pp.user_id
       LEFT JOIN reviews r    ON r.booking_id = b.id
      WHERE $whereSql
      ORDER BY CASE b.status
                 WHEN 'in_progress' THEN 1
                 WHEN 'confirmed' THEN 2
                 WHEN 'pending' THEN 3
                 WHEN 'completed' THEN 4
                 WHEN 'rejected' THEN 5
                 WHEN 'cancelled' THEN 6
                 ELSE 7
               END,
               b.booking_date DESC, b.booking_time DESC"
);
$st->execute($params);
$rows = $st->fetchAll();

$page_title = 'My Bookings';
$breadcrumbs = [['label' => 'Dashboard', 'url' => base_url('customer/index.php')], ['label' => 'My Bookings']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">My Bookings</h1>
    <p class="text-muted-2 mb-0"><?= e($counts['all']) ?> booking<?= $counts['all'] === 1 ? '' : 's' ?> in total</p>
  </div>
  <a class="btn btn-primary btn-touch px-3" href="<?= e(base_url('services.php')) ?>" data-i18n="+ Book a service"><?= e(lf_t('+ Book a service')) ?></a>
</div>

<!-- Filter tabs -->
<ul class="nav nav-pills flex-wrap gap-1 mb-3">
  <?php foreach ($groups as $key => [$label, $_]): ?>
    <li class="nav-item">
      <a class="nav-link<?= $filter === $key ? ' active' : '' ?>"
         href="<?= e(base_url('customer/bookings.php?filter=' . $key)) ?>">
        <?= e($label) ?> <span class="badge bg-light text-dark ms-1"><?= (int)$counts[$key] ?></span>
      </a>
    </li>
  <?php endforeach; ?>
</ul>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">📋</div>
      <h5><?= e($filterLabel === 'All bookings' ? 'No bookings yet' : 'Nothing in “' . $filterLabel . '”') ?></h5>
      <p>
        <?= $filter === 'all'
            ? 'Find a verified pro in your area and book a time slot that suits you.'
            : 'Switch to another tab to see the rest of your booking history.' ?>
      </p>
      <?php if ($filter === 'all'): ?>
        <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">Browse services</a>
      <?php else: ?>
        <a class="btn btn-outline-secondary" href="<?= e(base_url('customer/bookings.php')) ?>">Show all bookings</a>
      <?php endif; ?>
    </div>
  </div>
<?php else: ?>
  <div class="d-grid gap-3">
    <?php foreach ($rows as $r): ?>
      <?php $isUpcoming = $r['booking_date'] >= date('Y-m-d') && in_array($r['status'], ['pending', 'confirmed', 'in_progress'], true); ?>
      <div class="card p-3 p-lg-4">
        <div class="row g-3 align-items-center">
          <div class="col-lg-7">
            <div class="d-flex gap-3 align-items-start flex-wrap">
              <?= avatar($r['provider_name'], 'lg') ?>
              <div class="min-w-0">
                <div class="d-flex align-items-center gap-2 flex-wrap mb-1">
                  <span class="fw-semibold"><?= e($r['service_name']) ?></span>
                  <?= booking_status_badge($r['status'], !empty($r['has_dispute'])) ?>
                  <?= payment_status_badge($r['payment_status']) ?>
                </div>
                <div class="small text-muted-2">
                  <?= e($r['provider_name']) ?>
                  <?php if ($isUpcoming): ?>
                    · <?= $r['booking_date'] === date('Y-m-d') ? 'Today' : e(nice_date($r['booking_date'], 'D d M')) ?>
                    at <?= e(nice_time($r['booking_time'])) ?>
                  <?php else: ?>
                    · <?= e(nice_date($r['booking_date'])) ?> at <?= e(nice_time($r['booking_time'])) ?>
                  <?php endif; ?>
                </div>
                <div class="small text-muted-2">📍 <?= e(excerpt($r['address'], 60)) ?></div>
                <div class="small mt-1">Booking #<?= (int)$r['id'] ?> · <?= e(money($r['estimated_price'])) ?></div>
                <?php if ($r['cancel_reason']): ?>
                  <div class="small text-danger mt-1">Reason: <?= e($r['cancel_reason']) ?></div>
                <?php endif; ?>
                <div class="mt-2"><?= render_booking_stepper($r, !empty($r['has_dispute']), true) ?></div>
              </div>
            </div>
          </div>

          <div class="col-lg-5">
            <div class="d-flex flex-wrap gap-2 justify-content-lg-end">
              <?php if (is_payable($r)): ?>
                <a class="btn btn-success btn-touch px-3 flex-grow-1 flex-lg-grow-0" href="<?= e(base_url('payment.php?booking=' . (int)$r['id'])) ?>">
                  <span data-i18n="Pay now"><?= e(lf_t('Pay now')) ?></span> · <?= e(money($r['estimated_price'])) ?>
                </a>
              <?php elseif ($r['status'] === 'completed'): ?>
                <a class="btn btn-<?= $r['reviewed'] ? 'outline-primary' : 'primary' ?> btn-touch px-3 flex-grow-1 flex-lg-grow-0"
                   href="<?= e(base_url('review.php?booking=' . (int)$r['id'])) ?>">
                  <?= $r['reviewed'] ? 'Edit review' : '★ Leave a review' ?>
                </a>
              <?php else: ?>
                <a class="btn btn-primary btn-touch px-3 flex-grow-1 flex-lg-grow-0" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>" data-i18n="View booking">
                  <?= e(lf_t('View booking')) ?>
                </a>
              <?php endif; ?>
            </div>

            <details class="lf-more-details mt-2 text-lg-end">
              <summary><span data-i18n="More details"><?= e(lf_t('More details')) ?></span> ▾</summary>
              <div class="pt-2 mt-2 border-top d-flex flex-wrap gap-2 justify-content-lg-end align-items-center text-start">
                <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>" data-i18n="Details">
                  <?= e(lf_t('Details')) ?>
                </a>

                <?php if (customer_can_cancel($r['status'])): ?>
                  <form method="post" class="d-inline d-flex gap-1"
                        data-confirm="Cancel booking #<?= (int)$r['id'] ?>? This cannot be undone.">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                    <input class="form-control form-control-sm cancel-reason" name="cancel_reason" maxlength="255"
                           placeholder="Reason (optional)"
                           aria-label="Reason for cancelling booking <?= (int)$r['id'] ?>">
                    <button class="btn btn-sm btn-outline-danger text-nowrap" name="action" value="cancel" data-i18n="Cancel"><?= e(lf_t('Cancel')) ?></button>
                  </form>
                <?php endif; ?>

                <?php if (in_array($r['status'], ['rejected', 'cancelled'], true) && $r['payment_status'] === 'unpaid'): ?>
                  <form method="post" class="d-inline"
                        data-confirm="Remove booking #<?= (int)$r['id'] ?> from your history?">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                    <button class="btn btn-sm btn-outline-secondary" name="action" value="delete" data-i18n="Remove"><?= e(lf_t('Remove')) ?></button>
                  </form>
                <?php endif; ?>

                <?php if ($r['status'] === 'completed' || $r['status'] === 'rejected' || $r['status'] === 'cancelled'): ?>
                  <a class="btn btn-sm btn-outline-danger" href="<?= e(base_url('complaint.php?booking=' . (int)$r['id'])) ?>">
                    Report issue
                  </a>
                <?php endif; ?>
              </div>
            </details>
          </div>
        </div>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
