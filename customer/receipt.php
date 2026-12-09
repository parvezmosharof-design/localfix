<?php
/**
 * Printable receipt for a paid booking.
 */
require __DIR__ . '/../config/database.php';
require_login();

$bid = (int)query('booking', '0');
$me  = current_user();
$uid = (int)$me['id'];

$st = $pdo->prepare(
    "SELECT b.*, s.name AS service_name,
            cu.name AS customer_name, cu.email AS customer_email, cu.phone AS customer_phone,
            cp.address AS customer_address, cp.city AS customer_city,
            u.name AS provider_name, u.phone AS provider_phone,
            pp.service_area
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN users cu             ON cu.id = b.customer_id
       LEFT JOIN customer_profiles cp ON cp.user_id = cu.id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u              ON u.id = pp.user_id
      WHERE b.id = ?"
);
$st->execute([$bid]);
$b = $st->fetch();

if (!$b) {
    abort(404, 'Booking not found', 'That booking does not exist.');
}

$isCustomer = $me['role'] === 'customer' && (int)$b['customer_id'] === $uid;
$isAdmin    = $me['role'] === 'admin';

if (!$isCustomer && !$isAdmin) {
    // A provider may see receipts for their own jobs.
    $pp = $pdo->prepare("SELECT id FROM provider_profiles WHERE user_id = ?");
    $pp->execute([$uid]);
    if ((int)$pp->fetchColumn() !== (int)$b['provider_id']) {
        abort(403, 'Access denied', 'This receipt belongs to another account.');
    }
}

$paySt = $pdo->prepare("SELECT * FROM payments WHERE booking_id = ? ORDER BY id DESC");
$paySt->execute([$bid]);
$payments = $paySt->fetchAll();

if (!$payments) {
    flash('info', 'No payment has been recorded for this booking yet.');
    redirect('booking.php?id=' . $bid);
}

$latest = $payments[0];

$page_title = 'Receipt ' . ($latest['invoice_no'] ?: ('#' . $bid));
$breadcrumbs = [
    ['label' => 'My Bookings', 'url' => base_url(bookings_url_for($me['role']))],
    ['label' => 'Booking #' . $bid, 'url' => base_url('booking.php?id=' . $bid)],
    ['label' => 'Receipt'],
];
include __DIR__ . '/../includes/header.php';
?>

<div class="row justify-content-center">
  <div class="col-lg-7">
    <div class="card p-4 p-lg-5">
      <div class="d-flex justify-content-between align-items-start gap-3 mb-4">
        <div>
          <div class="d-flex align-items-center gap-2 fw-bold fs-5">
            <span class="brand-mark">🔧</span> LocalFix
          </div>
          <div class="small text-muted-2">Payment receipt</div>
        </div>
        <div class="text-end">
          <div class="fw-bold"><?= e($latest['invoice_no'] ?: '—') ?></div>
          <div class="small text-muted-2"><?= e(nice_date($latest['created_at'])) ?></div>
        </div>
      </div>

      <div class="receipt p-3 p-lg-4 mb-4">
        <div class="row g-3 mb-3">
          <div class="col-6">
            <div class="form-section-title mb-1">Billed to</div>
            <div class="small fw-semibold"><?= e($b['customer_name']) ?></div>
            <div class="small text-muted-2"><?= e($b['customer_email']) ?></div>
            <?php if ($b['customer_address']): ?>
              <div class="small text-muted-2"><?= e($b['customer_address']) ?><?= $b['customer_city'] ? ', ' . e($b['customer_city']) : '' ?></div>
            <?php endif; ?>
          </div>
          <div class="col-6">
            <div class="form-section-title mb-1">Service provider</div>
            <div class="small fw-semibold"><?= e($b['provider_name']) ?></div>
            <?php if ($b['provider_phone']): ?>
              <div class="small text-muted-2"><?= e($b['provider_phone']) ?></div>
            <?php endif; ?>
            <div class="small text-muted-2">Booking #<?= (int)$b['id'] ?></div>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-sm">
            <thead><tr><th>Description</th><th class="text-end">Amount</th></tr></thead>
            <tbody>
              <?php foreach ($payments as $p): ?>
                <tr>
                  <td>
                    <?= e($b['service_name']) ?>
                    <div class="small text-muted-2">
                      <?= e($p['method']) ?> · ref <?= e($p['transaction_ref'] ?: '—') ?>
                      <?= $p['invoice_no'] ? ' · ' . e($p['invoice_no']) : '' ?>
                    </div>
                  </td>
                  <td class="text-end fw-semibold"><?= e(money($p['amount'])) ?></td>
                </tr>
              <?php endforeach; ?>
            </tbody>
            <tfoot>
              <tr>
                <th class="text-end">Total <?= $latest['status'] === 'refunded' ? '(refunded)' : 'paid' ?></th>
                <th class="text-end fs-5"><?= e(money($latest['amount'])) ?></th>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-4">
        <div>
          <?= payment_status_badge($b['payment_status']) ?>
          <span class="small text-muted-2 ms-2">Paid via <?= e($latest['method']) ?></span>
        </div>
        <span class="small text-muted-2"><?= e(nice_datetime($latest['created_at'])) ?></span>
      </div>

      <?php if ($latest['status'] === 'refunded'): ?>
        <div class="alert alert-secondary">
          This payment was refunded<?= $latest['refund_ref'] ? ' (ref ' . e($latest['refund_ref']) . ')' : '' ?>.
        </div>
      <?php endif; ?>

      <div class="d-flex flex-wrap gap-2 no-print">
        <button class="btn btn-primary" onclick="window.print()">Print / save PDF</button>
        <a class="btn btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . $bid)) ?>">Back to booking</a>
        <?php if ($isCustomer): ?>
          <a class="btn btn-outline-secondary" href="<?= e(base_url('customer/payments.php')) ?>">All payments</a>
        <?php endif; ?>
      </div>

      <p class="small text-muted-2 text-center mt-4 mb-0">
        This is a computer generated receipt from a demonstration system.
      </p>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
