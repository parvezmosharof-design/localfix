<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$filter = query('status', 'paid');
$groups = ['paid' => 'Paid', 'refunded' => 'Refunded', 'all' => 'All payments'];
if (!isset($groups[$filter])) {
    $filter = 'paid';
}

$from = " FROM payments pay
          JOIN bookings b           ON b.id = pay.booking_id
          JOIN services s           ON s.id = b.service_id
          JOIN users cu             ON cu.id = b.customer_id
          JOIN provider_profiles pp ON pp.id = b.provider_id
          JOIN users pu             ON pu.id = pp.user_id ";

$where  = $filter === 'all' ? '' : 'WHERE pay.status = ?';
$params = $filter === 'all' ? [] : [$filter];

$sumSt = $pdo->prepare(
    "SELECT COUNT(*) AS n, COALESCE(SUM(pay.amount),0) AS total $from $where"
);
$sumSt->execute($params);
$summary = $sumSt->fetch();

$countSt = $pdo->prepare("SELECT COUNT(*) $from $where");
$countSt->execute($params);
$p = paginate((int)$countSt->fetchColumn(), 20);

$st = $pdo->prepare(
    "SELECT pay.*, b.booking_date, b.status AS booking_status,
            s.name AS service_name, cu.name AS customer_name, pu.name AS provider_name
       $from $where
      ORDER BY pay.created_at DESC
      LIMIT {$p['per_page']} OFFSET {$p['offset']}"
);
$st->execute($params);
$rows = $st->fetchAll();

// Provider earnings, useful for settling up.
$earnings = $pdo->query(
    "SELECT pu.name, COUNT(*) AS jobs, COALESCE(SUM(pay.amount),0) AS earned
       $from
      WHERE pay.status = 'paid'
      GROUP BY pp.id, pu.name
      ORDER BY earned DESC"
)->fetchAll();

$page_title = 'Payments';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Payments']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Payments</h1>
    <p class="text-muted-2 mb-0">Demo payment records. Refunds are issued from the booking or provider page.</p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
</div>

<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['🧾', 'secondary', (string)$summary['n'], 'Invoices in this list'],
      ['💵', 'success',   e(money($summary['total'])), 'Total value'],
      ['♻️', 'danger',    e(money((float)$pdo->query("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'refunded'")->fetchColumn())), 'Refunded to date'],
  ];
  foreach ($cards as [$icon, $color, $value, $label]): ?>
    <div class="col-md-4">
      <div class="card stat-card p-3">
        <span class="stat-icon bg-<?= e($color) ?>-subtle"><?= e($icon) ?></span>
        <div>
          <div class="stat-value"><?= e($value) ?></div>
          <div class="stat-label"><?= e($label) ?></div>
        </div>
      </div>
    </div>
  <?php endforeach; ?>
</div>

<ul class="nav nav-pills flex-wrap gap-1 mb-3">
  <?php foreach ($groups as $key => $label): ?>
    <li class="nav-item">
      <a class="nav-link<?= $filter === $key ? ' active' : '' ?>" href="<?= e(base_url('admin/payments.php?status=' . $key)) ?>">
        <?= e($label) ?>
      </a>
    </li>
  <?php endforeach; ?>
</ul>

<div class="row g-4">
  <div class="col-lg-8">
    <div class="card">
      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr><th>Invoice</th><th>Booking</th><th>Customer</th><th>Provider</th><th>Method</th><th>Date</th><th>Amount</th><th>Status</th></tr>
          </thead>
          <tbody>
            <?php if (!$rows): ?>
              <tr><td colspan="8" class="text-center text-muted-2 py-4">No payments in this list.</td></tr>
            <?php endif; ?>
            <?php foreach ($rows as $r): ?>
              <tr>
                <td class="small font-monospace"><?= e($r['invoice_no'] ?: '—') ?></td>
                <td class="small">
                  <a href="<?= e(base_url('booking.php?id=' . (int)$r['booking_id'])) ?>">#<?= (int)$r['booking_id'] ?></a>
                  <div class="text-muted-2"><?= e($r['service_name']) ?></div>
                </td>
                <td class="small"><?= e($r['customer_name']) ?></td>
                <td class="small"><?= e($r['provider_name']) ?></td>
                <td class="small"><?= e($r['method'] ?: '—') ?></td>
                <td class="small text-muted-2"><?= e(nice_date($r['created_at'], 'd M Y')) ?></td>
                <td class="small fw-semibold"><?= e(money($r['amount'])) ?></td>
                <td>
                  <span class="badge status-badge bg-<?= $r['status'] === 'paid' ? 'success' : 'danger' ?>"><?= e(label($r['status'])) ?></span>
                  <?php if ($r['refund_ref']): ?>
                    <div class="small text-muted-2"><?= e($r['refund_ref']) ?></div>
                  <?php endif; ?>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>

    <?= render_pagination($p, 'admin/payments.php') ?>
  </div>

  <div class="col-lg-4">
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">Earnings by provider</h2>
      <?php if (!$earnings): ?>
        <p class="small text-muted-2 mb-0">No completed payments yet.</p>
      <?php else: ?>
        <dl class="kv">
          <?php foreach ($earnings as $er): ?>
            <dt><?= e($er['name']) ?> <span class="text-muted-2">(<?= (int)$er['jobs'] ?>)</span></dt>
            <dd><?= e(money($er['earned'])) ?></dd>
          <?php endforeach; ?>
        </dl>
      <?php endif; ?>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
