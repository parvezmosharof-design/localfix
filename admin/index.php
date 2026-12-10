<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

// Consolidate all platform counts & revenue figures into ONE single SQL round-trip.
$m = $pdo->query(
    "SELECT
        (SELECT COUNT(*) FROM users) AS users,
        (SELECT COUNT(*) FROM provider_profiles) AS providers,
        (SELECT COUNT(*) FROM bookings) AS bookings,
        (SELECT COUNT(*) FROM services) AS services,
        (SELECT COUNT(*) FROM provider_profiles WHERE verification_status = 'pending') AS pending_providers,
        (SELECT COUNT(*) FROM complaints WHERE status <> 'resolved') AS open_complaints,
        (SELECT COUNT(*) FROM bookings WHERE status = 'pending') AS new_bookings,
        COALESCE((SELECT SUM(amount) FROM payments WHERE status = 'paid'), 0) AS revenue_total,
        COALESCE((SELECT COUNT(*) FROM payments WHERE status = 'paid'), 0) AS invoices_paid,
        COALESCE((SELECT SUM(amount) FROM payments WHERE status = 'paid' AND created_at >= date_trunc('month', CURRENT_DATE)), 0) AS month_revenue,
        COALESCE((SELECT SUM(amount) FROM payments WHERE status = 'refunded'), 0) AS refunded"
)->fetch() ?: [];

$pendingProviders = (int)($m['pending_providers'] ?? 0);
$openComplaints   = (int)($m['open_complaints'] ?? 0);
$newBookings      = (int)($m['new_bookings'] ?? 0);
$revenue          = ['total' => (float)($m['revenue_total'] ?? 0), 'invoices' => (int)($m['invoices_paid'] ?? 0)];
$monthRevenue     = (float)($m['month_revenue'] ?? 0);
$refunded         = (float)($m['refunded'] ?? 0);

$topProviders = $pdo->query(
    "SELECT pp.id, u.name,
            COALESCE(SUM(CASE WHEN b.status IN ('pending','confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS open_jobs,
            COUNT(b.id) AS total_jobs
       FROM provider_profiles pp
       JOIN users u ON u.id = pp.user_id
       LEFT JOIN bookings b ON b.provider_id = pp.id
      WHERE pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'
      GROUP BY pp.id, u.name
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
    "SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC, id DESC LIMIT 6"
)->fetchAll();

$page_title = 'Admin Dashboard';
$breadcrumbs = [['label' => 'Admin']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
  <div>
    <h1 class="h3 page-title mb-1" data-i18n="Admin overview"><?= e(lf_t('Admin overview')) ?></h1>
    <p class="text-muted-2 mb-0">Platform operations and revenue at a glance.</p>
  </div>
  <a class="btn btn-primary" href="<?= e(base_url('admin/providers.php?filter=pending')) ?>">
    Review <?= $pendingProviders ?> pending pro<?= $pendingProviders === 1 ? '' : 's' ?>
  </a>
</div>

<?php if ($pendingProviders || $openComplaints || $newBookings): ?>
  <div class="alert alert-light border d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
    <div class="d-flex flex-wrap gap-3 small">
      <?php if ($pendingProviders): ?><a class="text-decoration-none fw-semibold" href="<?= e(base_url('admin/providers.php?filter=pending')) ?>">🪪 <?= $pendingProviders ?> pending provider<?= $pendingProviders === 1 ? '' : 's' ?></a><?php endif; ?>
      <?php if ($openComplaints): ?><a class="text-decoration-none fw-semibold text-danger" href="<?= e(base_url('admin/complaints.php?filter=open')) ?>">📣 <?= $openComplaints ?> open complaint<?= $openComplaints === 1 ? '' : 's' ?></a><?php endif; ?>
      <?php if ($newBookings): ?><a class="text-decoration-none fw-semibold" href="<?= e(base_url('admin/bookings.php?status=pending')) ?>">📅 <?= $newBookings ?> unanswered booking<?= $newBookings === 1 ? '' : 's' ?></a><?php endif; ?>
    </div>
  </div>
<?php endif; ?>

<!-- Headline KPIs -->
<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['💰', 'success', money_short($revenue['total']),       'Gross revenue', 'admin/payments.php'],
      ['📅', 'primary', (string)(int)($m['bookings'] ?? 0),  'Bookings',      'admin/bookings.php'],
      ['🧑‍🔧', 'warning', (string)(int)($m['providers'] ?? 0), 'Providers',     'admin/providers.php'],
      ['👥', 'dark',    (string)(int)($m['users'] ?? 0),     'Users',         'admin/users.php'],
  ];
  foreach ($cards as [$icon, $color, $value, $label, $url]): ?>
    <div class="col-6 col-lg-3">
      <a class="text-decoration-none" href="<?= e(base_url($url)) ?>">
        <div class="card stat-card p-3 card-hover h-100">
          <span class="stat-icon bg-<?= e($color) ?>-subtle"><?= e($icon) ?></span>
          <div>
            <div class="stat-value"><?= e($value) ?></div>
            <div class="stat-label" data-i18n="<?= e($label) ?>"><?= e(lf_t($label)) ?></div>
          </div>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<ul class="nav nav-pills mb-3 gap-2" role="tablist">
  <li class="nav-item" role="presentation">
    <button class="nav-link active" data-bs-toggle="pill" data-bs-target="#adm-bookings" type="button" role="tab">
      Latest bookings
    </button>
  </li>
  <li class="nav-item" role="presentation">
    <button class="nav-link" data-bs-toggle="pill" data-bs-target="#adm-finance" type="button" role="tab">
      Revenue &amp; Accounts
    </button>
  </li>
  <li class="nav-item" role="presentation">
    <button class="nav-link" data-bs-toggle="pill" data-bs-target="#adm-pros" type="button" role="tab">
      Provider workload
    </button>
  </li>
</ul>

<div class="tab-content">
  <div class="tab-pane fade show active" id="adm-bookings" role="tabpanel">
    <div class="card p-4">
      <div class="d-flex justify-content-between align-items-center mb-3">
        <h2 class="h6 fw-semibold mb-0">Latest bookings</h2>
        <a class="small" href="<?= e(base_url('admin/bookings.php')) ?>">Manage all →</a>
      </div>
      <?php if (!$recentBookings): ?>
        <p class="text-muted-2 small mb-0">No bookings yet.</p>
      <?php else: ?>
        <div class="table-responsive">
          <table class="table table-sm mb-0">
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

  <div class="tab-pane fade" id="adm-finance" role="tabpanel">
    <div class="row g-4">
      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <h2 class="h6 fw-semibold mb-3">Revenue</h2>
          <dl class="kv"><dt>Gross collected (<?= (int)$revenue['invoices'] ?> invoices)</dt><dd><?= e(money($revenue['total'])) ?></dd></dl>
          <dl class="kv"><dt>Collected this month</dt><dd><?= e(money($monthRevenue)) ?></dd></dl>
          <dl class="kv"><dt>Refunded</dt><dd class="text-danger">-<?= e(money($refunded)) ?></dd></dl>
          <dl class="kv"><dt>Net</dt><dd class="text-success fw-semibold"><?= e(money($revenue['total'] - $refunded)) ?></dd></dl>
          <div class="d-flex gap-2 mt-3">
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('admin/payments.php')) ?>">Payment report</a>
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('admin/reviews.php')) ?>">Reviews</a>
          </div>
        </div>
      </div>
      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h2 class="h6 fw-semibold mb-0">Newest accounts</h2>
            <a class="small" href="<?= e(base_url('admin/users.php')) ?>">Manage users →</a>
          </div>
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
        </div>
      </div>
    </div>
  </div>

  <div class="tab-pane fade" id="adm-pros" role="tabpanel">
    <div class="card p-4">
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
                <div class="small text-muted-2"><?= (int)$tp['total_jobs'] ?> jobs total</div>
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

<?php include __DIR__ . '/../includes/footer.php'; ?>
