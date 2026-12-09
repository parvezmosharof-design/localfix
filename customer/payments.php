<?php
/**
 * Payment history for a customer, with a running total.
 */
require __DIR__ . '/../config/database.php';
require_role('customer');

$uid = (int)current_user()['id'];

$st = $pdo->prepare(
    "SELECT p.*, b.booking_date, s.name AS service_name, u.name AS provider_name
       FROM payments p
       JOIN bookings b  ON b.id = p.booking_id
       JOIN services s   ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u      ON u.id = pp.user_id
      WHERE b.customer_id = ?
      ORDER BY p.created_at DESC, p.id DESC"
);
$st->execute([$uid]);
$rows = $st->fetchAll();

$paid    = 0.0;
$refunded = 0.0;
foreach ($rows as $r) {
    if ($r['status'] === 'refunded') {
        $refunded += (float)$r['amount'];
    } else {
        $paid += (float)$r['amount'];
    }
}

$unpaidStmt = $pdo->prepare(
    "SELECT COUNT(*) FROM bookings
      WHERE customer_id = ? AND payment_status = 'unpaid'
        AND status IN ('confirmed','in_progress','completed')"
);
$unpaidStmt->execute([$uid]);
$unpaid = (int)$unpaidStmt->fetchColumn();

$page_title = 'Payment History';
$breadcrumbs = [['label' => 'Dashboard', 'url' => base_url('customer/index.php')], ['label' => 'Payments']];
include __DIR__ . '/../includes/header.php';
?>

<h1 class="h3 page-title mb-1">Payment history</h1>
<p class="text-muted-2 mb-4">Every receipt raised against your bookings.</p>

<div class="row g-3 mb-4">
  <div class="col-6 col-lg-3">
    <div class="card stat-card p-3 h-100">
      <span class="stat-icon bg-success-subtle">💰</span>
      <div>
        <div class="stat-value"><?= e(money_short($paid)) ?></div>
        <div class="stat-label">Total paid</div>
      </div>
    </div>
  </div>
  <div class="col-6 col-lg-3">
    <div class="card stat-card p-3 h-100">
      <span class="stat-icon bg-secondary-subtle">↩️</span>
      <div>
        <div class="stat-value"><?= e(money_short($refunded)) ?></div>
        <div class="stat-label">Refunded</div>
      </div>
    </div>
  </div>
  <div class="col-6 col-lg-3">
    <div class="card stat-card p-3 h-100">
      <span class="stat-icon bg-primary-subtle">🧾</span>
      <div>
        <div class="stat-value"><?= count($rows) ?></div>
        <div class="stat-label">Invoices</div>
      </div>
    </div>
  </div>
  <div class="col-6 col-lg-3">
    <div class="card stat-card p-3 h-100">
      <span class="stat-icon bg-warning-subtle">⏳</span>
      <div>
        <div class="stat-value"><?= $unpaid ?></div>
        <div class="stat-label">Awaiting payment</div>
      </div>
    </div>
  </div>
</div>

<?php if (!$rows): ?>
  <div class="card">
    <div class="empty-state">
      <div class="empty-icon">🧾</div>
      <h5>No payments yet</h5>
      <p>Once a provider completes a job you can settle the bill, and the receipt will appear here.</p>
      <a class="btn btn-primary" href="<?= e(base_url('customer/bookings.php')) ?>">View my bookings</a>
    </div>
  </div>
<?php else: ?>
  <div class="card">
    <div class="table-responsive">
      <table class="table">
        <thead>
          <tr>
            <th>Invoice</th><th>Booking</th><th>Service</th><th>Provider</th>
            <th>Method</th><th>Amount</th><th>Status</th><th>Date</th><th></th>
          </tr>
        </thead>
        <tbody>
          <?php foreach ($rows as $r): ?>
            <tr>
              <td><code class="small"><?= e($r['invoice_no'] ?: '—') ?></code></td>
              <td>
                <a class="small" href="<?= e(base_url('booking.php?id=' . (int)$r['booking_id'])) ?>">#<?= (int)$r['booking_id'] ?></a>
                <div class="small text-muted-2"><?= e(nice_date($r['booking_date'])) ?></div>
              </td>
              <td class="small"><?= e($r['service_name']) ?></td>
              <td class="small"><?= e($r['provider_name']) ?></td>
              <td class="small"><?= e($r['method']) ?></td>
              <td class="fw-semibold"><?= e(money($r['amount'])) ?></td>
              <td>
                <span class="badge status-badge bg-<?= $r['status'] === 'refunded' ? 'secondary' : 'success' ?>">
                  <?= e(label($r['status'])) ?>
                </span>
              </td>
              <td class="small text-muted-2"><?= e(time_ago($r['created_at'])) ?></td>
              <td>
                <a class="btn btn-sm btn-outline-secondary"
                   href="<?= e(base_url('customer/receipt.php?booking=' . (int)$r['booking_id'])) ?>">Receipt</a>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
<?php endif; ?>

<?php include __DIR__ . '/../includes/footer.php'; ?>
