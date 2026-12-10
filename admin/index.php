<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$counts = [];
foreach (['users', 'provider_profiles', 'bookings', 'complaints', 'services'] as $table) {
    $counts[$table] = (int)$pdo->query("SELECT COUNT(*) FROM $table")->fetchColumn();
}

$pendingProviders = (int)$pdo->query("SELECT COUNT(*) FROM provider_profiles WHERE verification_status = 'pending'")->fetchColumn();
$openComplaints   = (int)$pdo->query("SELECT COUNT(*) FROM complaints WHERE status <> 'resolved'")->fetchColumn();
$newBookings      = (int)$pdo->query("SELECT COUNT(*) FROM bookings WHERE status = 'pending'")->fetchColumn();

$revenueSt = $pdo->query(
    "SELECT COALESCE(SUM(amount),0) AS total, COUNT(*) AS invoices
       FROM payments WHERE status = 'paid'"
);
$revenue = $revenueSt->fetch();

$monthSt = $pdo->query(
    "SELECT COALESCE(SUM(amount),0) FROM payments
      WHERE status = 'paid' AND created_at >= date_trunc('month', CURRENT_DATE)"
);
$monthRevenue = (float)$monthSt->fetchColumn();

$refundSt = $pdo->query("SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'refunded'");
$refunded = (float)$refundSt->fetchColumn();

// Busy providers, by open workload.
$topProviders = $pdo->query(
    "SELECT pp.id, u.name, pp.verification_status,
            COALESCE(SUM(CASE WHEN b.status IN ('pending','confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS open_jobs,
            COUNT(b.id) AS total_jobs
       FROM provider_profiles pp
       JOIN users u ON u.id = pp.user_id
       LEFT JOIN bookings b ON b.provider_id = pp.id
      WHERE pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'
      GROUP BY pp.id, u.name, pp.verification_status
      ORDER BY open_jobs DESC, total_jobs DESC
      LIMIT 5"
)->fetchAll();

$recentBookings = $pdo->query(
    "SELECT b.id, b.booking_date, b.status, b.estimated_price, s.name AS service_name,
            cu.name AS customer_name, u.name AS provider_name,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN users cu             ON cu.id = b.customer_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u              ON u.id = pp.user_id
      ORDER BY b.created_at DESC
      LIMIT 8"
)->fetchAll();

$recentUsers = $pdo->query(
    "SELECT id, name, email, role, status, created_at FROM users ORDER BY created_at DESC, id DESC LIMIT 6"
)->fetchAll();

$page_title = 'Admin Dashboard';
$breadcrumbs = [['label' => 'Admin']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Admin dashboard</h1>
    <p class="text-muted-2 mb-0">Platform health at a glance.</p>
  </div>
  <a class="btn btn-primary" href="<?= e(base_url('admin/providers.php?filter=pending')) ?>">
    Review <?= $pendingProviders ?> pending provider<?= $pendingProviders === 1 ? '' : 's' ?>
  </a>
</div>

<div class="chip-row mb-4">
  <a class="badge-filter" href="<?= e(base_url('admin/bookings.php')) ?>">📅 All bookings</a>
  <a class="badge-filter" href="<?= e(base_url('admin/providers.php?filter=pending')) ?>">🪪 Pending pros (<?= $pendingProviders ?>)</a>
  <a class="badge-filter" href="<?= e(base_url('admin/complaints.php?filter=open')) ?>">📣 Open disputes (<?= $openComplaints ?>)</a>
  <a class="badge-filter" href="<?= e(base_url('admin/payments.php')) ?>">💳 Payment ledger</a>
  <a class="badge-filter" href="<?= e(base_url('admin/services.php')) ?>">🛠️ Services</a>
  <a class="badge-filter" href="<?= e(base_url('admin/users.php')) ?>">👥 Users</a>
</div>

<?php if ($pendingProviders || $openComplaints || $newBookings): ?>
  <div class="row g-3 mb-4">
    <?php
    $alerts = [
        [$pendingProviders, 'Provider applications waiting for review', 'admin/providers.php?filter=pending', 'warning'],
        [$openComplaints, 'Complaints not yet resolved', 'admin/complaints.php?filter=open', 'danger'],
        [$newBookings, 'Bookings not yet answered by a provider', 'admin/bookings.php?filter=pending', 'info'],
    ];
    foreach ($alerts as [$n, $label, $url, $color]):
        if ($n <= 0) { continue; } ?>
      <div class="col-md-4">
        <a class="text-decoration-none" href="<?= e(base_url($url)) ?>">
          <div class="card flex-row p-3 h-100 d-flex gap-3 align-items-start card-hover border-<?= e($color) ?>-subtle">
            <span class="stat-icon bg-<?= e($color) ?>-subtle">🔔</span>
            <div>
              <div class="fw-bold"><?= (int)$n ?></div>
              <div class="small text-muted-2"><?= e($label) ?></div>
            </div>
          </div>
        </a>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<!-- Headline stats -->
<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['💰', 'success', e(money_short($revenue['total'])), 'Gross revenue', 'admin/payments.php'],
      ['📈', 'primary',  e(money_short($monthRevenue)), 'This month',     'admin/payments.php'],
      ['🧑‍🔧', 'warning', (string)$counts['provider_profiles'], 'Providers',  'admin/providers.php'],
      ['📅', 'dark',     (string)$counts['bookings'],          'Bookings',    'admin/bookings.php'],
      ['👥', 'info',     (string)$counts['users'],             'Users',       'admin/users.php'],
      ['🛠️', 'secondary',(string)$counts['services'],          'Services',    'admin/services.php'],
  ];
  foreach ($cards as [$icon, $color, $value, $label, $url]): ?>
    <div class="col-6 col-md-4 col-lg-2">
      <a class="text-decoration-none" href="<?= e(base_url($url)) ?>">
        <div class="card stat-card p-3 h-100 card-hover flex-column align-items-start gap-2">
          <span class="stat-icon bg-<?= e($color) ?>-subtle"><?= e($icon) ?></span>
          <div>
            <div class="stat-value"><?= e($value) ?></div>
            <div class="stat-label"><?= e($label) ?></div>
          </div>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<div class="row g-4">
  <div class="col-lg-7">
    <!-- Recent bookings -->
    <div class="card mb-4">
      <div class="card-body p-4">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-semibold mb-0">Latest bookings</h2>
          <a class="small" href="<?= e(base_url('admin/bookings.php')) ?>">View all</a>
        </div>
        <?php if (!$recentBookings): ?>
          <p class="text-muted-2 small mb-0">No bookings yet.</p>
        <?php else: ?>
          <div class="table-responsive">
            <table class="table table-sm">
              <thead><tr><th>#</th><th>Service</th><th>Customer</th><th>Provider</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                <?php foreach ($recentBookings as $b): ?>
                  <tr data-href="<?= e(base_url('booking.php?id=' . (int)$b['id'])) ?>">
                    <td><?= (int)$b['id'] ?></td>
                    <td class="small"><?= e($b['service_name']) ?></td>
                    <td class="small"><?= e($b['customer_name']) ?></td>
                    <td class="small"><?= e($b['provider_name']) ?></td>
                    <td class="small text-muted-2"><?= e(nice_date($b['booking_date'], 'd M')) ?></td>
                    <td class="small fw-semibold"><?= e(money($b['estimated_price'])) ?></td>
                    <td><?= booking_status_badge($b['status'], !empty($b['has_dispute'])) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          </div>
        <?php endif; ?>
      </div>
    </div>

    <!-- Provider workload -->
    <div class="card">
      <div class="card-body p-4">
        <h2 class="h6 fw-semibold mb-3">Verified providers by workload</h2>
        <?php if (!$topProviders): ?>
          <p class="text-muted-2 small mb-0">No verified providers yet.</p>
        <?php else: ?>
          <div class="d-grid gap-2">
            <?php foreach ($topProviders as $tp): ?>
              <div class="d-flex gap-2 align-items-center p-2 rounded-2 border">
                <?= avatar($tp['name'], 'sm') ?>
                <div class="flex-grow-1 min-w-0">
                  <a class="small fw-semibold text-dark text-decoration-none"
                     href="<?= e(base_url('provider.php?id=' . (int)$tp['id'])) ?>"><?= e($tp['name']) ?></a>
                  <div class="small text-muted-2"><?= (int)$tp['total_jobs'] ?> jobs in total</div>
                </div>
                <span class="badge status-badge bg-<?= (int)$tp['open_jobs'] > 0 ? 'warning' : 'success' ?>">
                  <?= (int)$tp['open_jobs'] ?> open
                </span>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <div class="col-lg-5">
    <!-- Money -->
    <div class="card p-4 mb-4">
      <h2 class="h6 fw-semibold mb-3">Revenue</h2>
      <dl class="kv">
        <dt>Gross collected</dt>
        <dd><?= e(money($revenue['total'])) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Collected this month</dt>
        <dd><?= e(money($monthRevenue)) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Invoices raised</dt>
        <dd><?= (int)$revenue['invoices'] ?></dd>
      </dl>
      <dl class="kv">
        <dt>Refunded</dt>
        <dd class="text-danger">-<?= e(money($refunded)) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Net</dt>
        <dd class="text-success"><?= e(money($revenue['total'] - $refunded)) ?></dd>
      </dl>
      <a class="btn btn-outline-secondary btn-sm w-100 mt-3" href="<?= e(base_url('admin/payments.php')) ?>">
        Payment report
      </a>
      <a class="btn btn-outline-secondary btn-sm w-100 mt-2" href="<?= e(base_url('admin/reviews.php')) ?>">
        Manage reviews
      </a>
    </div>

    <!-- New signups -->
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3">Newest accounts</h2>
      <div class="d-grid gap-2">
        <?php foreach ($recentUsers as $u): ?>
          <div class="d-flex gap-2 align-items-center">
            <?= avatar($u['name'], 'sm') ?>
            <div class="flex-grow-1 min-w-0">
              <div class="small fw-semibold text-truncate"><?= e($u['name']) ?></div>
              <div class="small text-muted-2 text-truncate"><?= e($u['email']) ?></div>
            </div>
            <div class="text-end">
              <?= role_badge($u['role']) ?>
              <div class="small text-muted-2"><?= e(time_ago($u['created_at'])) ?></div>
            </div>
          </div>
        <?php endforeach; ?>
      </div>
      <a class="btn btn-outline-secondary btn-sm w-100 mt-3" href="<?= e(base_url('admin/users.php')) ?>">
        Manage all users
      </a>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
