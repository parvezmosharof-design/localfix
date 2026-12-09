<?php
require __DIR__ . '/../config/database.php';
require_role('customer');

$uid = (int)current_user()['id'];
$me  = current_user();

$stats = [];
$sStmt = $pdo->prepare("SELECT
      COUNT(*)                                                                             AS total,
      COALESCE(SUM(CASE WHEN status IN ('pending','confirmed','in_progress') THEN 1 ELSE 0 END), 0) AS active,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0)                   AS completed,
      COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0)                     AS pending
   FROM bookings WHERE customer_id = ?");
$sStmt->execute([$uid]);
$stats = $sStmt->fetch();

$spentStmt = $pdo->prepare(
    "SELECT COALESCE(SUM(p.amount), 0)
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
      WHERE b.customer_id = ? AND p.status = 'paid'"
);
$spentStmt->execute([$uid]);
$spent = (float)$spentStmt->fetchColumn();

$unpaidStmt = $pdo->prepare(
    "SELECT COUNT(*) FROM bookings
      WHERE customer_id = ? AND payment_status = 'unpaid'
        AND status IN ('confirmed','in_progress','completed')"
);
$unpaidStmt->execute([$uid]);
$unpaid = (int)$unpaidStmt->fetchColumn();

$toReviewStmt = $pdo->prepare(
    "SELECT COUNT(*) FROM bookings b
      LEFT JOIN reviews r ON r.booking_id = b.id
      WHERE b.customer_id = ? AND b.status = 'completed' AND r.id IS NULL"
);
$toReviewStmt->execute([$uid]);
$toReview = (int)$toReviewStmt->fetchColumn();

// The next job the customer still has to think about.
$nextSt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, u.name AS provider_name, u.phone AS provider_phone
       FROM bookings b
       JOIN services s        ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u           ON u.id = pp.user_id
      WHERE b.customer_id = ?
        AND b.status IN ('pending','confirmed','in_progress')
        AND (b.booking_date > CURRENT_DATE OR (b.booking_date = CURRENT_DATE AND b.booking_time >= LOCALTIME))
      ORDER BY b.booking_date, b.booking_time
      LIMIT 1"
);
$nextSt->execute([$uid]);
$next = $nextSt->fetch();

$recentSt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, u.name AS provider_name,
            (r.id IS NOT NULL) AS reviewed
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u              ON u.id = pp.user_id
       LEFT JOIN reviews r       ON r.booking_id = b.id
      WHERE b.customer_id = ?
      ORDER BY b.created_at DESC
      LIMIT 5"
);
$recentSt->execute([$uid]);
$recent = $recentSt->fetchAll();

$addrStmt = $pdo->prepare("SELECT address, city FROM customer_profiles WHERE user_id = ?");
$addrStmt->execute([$uid]);
$addr = $addrStmt->fetch();

$firstName = explode(' ', $me['name'])[0];
$hour      = (int)date('G');
$greeting  = $hour < 12 ? 'Good morning' : ($hour < 18 ? 'Good afternoon' : 'Good evening');

$page_title = 'Dashboard';
$breadcrumbs = [['label' => 'Dashboard']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
  <div>
    <h1 class="h3 page-title mb-1"><?= e($greeting) ?>, <?= e($firstName) ?> 👋</h1>
    <p class="text-muted-2 mb-0">Here is where your jobs stand today.</p>
  </div>
  <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">+ Book a service</a>
</div>

<?php if (!$addr || (!$addr['address'] && !$addr['city'])): ?>
  <div class="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2">
    <span>Add your service address so pros know exactly where to come.</span>
    <a class="btn btn-sm btn-dark" href="<?= e(base_url('profile.php')) ?>">Add address</a>
  </div>
<?php endif; ?>

<!-- Stats -->
<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['📋', 'primary',  'subtle', (int)$stats['total'],   'Total bookings', 'customer/bookings.php'],
      ['⚡', 'warning',  'subtle', (int)$stats['active'],  'Active now',     'customer/bookings.php?filter=active'],
      ['✅', 'success',  'subtle', (int)$stats['completed'],'Completed',      'customer/bookings.php?filter=completed'],
      ['💳', 'danger',   'subtle', e(money_short($spent)), 'Total spent',    'customer/payments.php'],
  ];
  foreach ($cards as [$icon, $color, $variant, $value, $label, $url]): ?>
    <div class="col-6 col-lg-3">
      <a class="text-decoration-none" href="<?= e(base_url($url)) ?>">
        <div class="card stat-card p-3 card-hover h-100">
          <span class="stat-icon bg-<?= e($color) ?>-<?= e($variant) ?>"><?= e($icon) ?></span>
          <div>
            <div class="stat-value"><?= e((string)$value) ?></div>
            <div class="stat-label"><?= e($label) ?></div>
          </div>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<!-- Things needing attention -->
<?php if ($unpaid > 0 || $toReview > 0): ?>
  <div class="row g-3 mb-4">
    <?php if ($unpaid > 0): ?>
      <div class="col-md-6">
        <div class="card flex-row p-3 h-100 d-flex gap-3 align-items-start">
          <span class="stat-icon bg-danger-subtle">💳</span>
          <div>
            <h2 class="h6 fw-semibold mb-1"><?= $unpaid ?> booking<?= $unpaid === 1 ? '' : 's' ?> awaiting payment</h2>
            <p class="small text-muted-2 mb-2">Settle the bill to close these jobs off.</p>
            <a class="btn btn-sm btn-outline-danger" href="<?= e(base_url('customer/bookings.php?filter=active')) ?>">Review and pay</a>
          </div>
        </div>
      </div>
    <?php endif; ?>
    <?php if ($toReview > 0): ?>
      <div class="col-md-6">
        <div class="card flex-row p-3 h-100 d-flex gap-3 align-items-start">
          <span class="stat-icon bg-warning-subtle">⭐</span>
          <div>
            <h2 class="h6 fw-semibold mb-1"><?= $toReview ?> job<?= $toReview === 1 ? '' : 's' ?> waiting for your review</h2>
            <p class="small text-muted-2 mb-2">Your rating helps other customers pick the right pro.</p>
            <a class="btn btn-sm btn-outline-warning" href="<?= e(base_url('customer/bookings.php?filter=completed')) ?>">Write a review</a>
          </div>
        </div>
      </div>
    <?php endif; ?>
  </div>
<?php endif; ?>

<div class="row g-4">
  <!-- Next appointment -->
  <div class="col-lg-7">
    <div class="card h-100">
      <div class="card-body p-4">
        <h2 class="h6 fw-semibold mb-3">Your next appointment</h2>

        <?php if (!$next): ?>
          <div class="empty-state py-4">
            <div class="empty-icon">🗓️</div>
            <h5>Nothing scheduled</h5>
            <p>When you book a pro, the appointment shows up here with all the details you need.</p>
            <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">Find a pro</a>
          </div>
        <?php else: ?>
          <div class="border rounded-3 p-3">
            <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap mb-2">
              <div>
                <div class="fw-semibold"><?= e($next['service_name']) ?></div>
                <div class="small text-muted-2">with <?= e($next['provider_name']) ?></div>
              </div>
              <?= booking_status_badge($next['status']) ?>
            </div>

            <div class="row g-2 small mb-3">
              <div class="col-6">
                <div class="text-muted-2">When</div>
                <div class="fw-semibold">
                  <?= $next['booking_date'] === date('Y-m-d') ? 'Today' : e(nice_date($next['booking_date'], 'D, d M Y')) ?>
                  at <?= e(nice_time($next['booking_time'])) ?>
                </div>
              </div>
              <div class="col-6">
                <div class="text-muted-2">Estimate</div>
                <div class="fw-semibold"><?= e(money($next['estimated_price'])) ?></div>
              </div>
              <div class="col-12">
                <div class="text-muted-2">Where</div>
                <div class="fw-semibold"><?= e($next['address']) ?></div>
              </div>
            </div>

            <?php if ($next['status'] === 'pending'): ?>
              <div class="callout callout-warning">
                Waiting for <?= e(explode(' ', $next['provider_name'])[0]) ?> to accept. You will get a notification.
              </div>
            <?php endif; ?>

            <div class="d-flex flex-wrap gap-2 mt-3">
              <a class="btn btn-sm btn-primary" href="<?= e(base_url('booking.php?id=' . (int)$next['id'])) ?>">View details</a>
              <?php if ($next['provider_phone']): ?>
                <a class="btn btn-sm btn-outline-secondary" href="tel:<?= e($next['provider_phone']) ?>">Call pro</a>
              <?php endif; ?>
              <?php if (is_payable($next)): ?>
                <a class="btn btn-sm btn-success" href="<?= e(base_url('payment.php?booking=' . (int)$next['id'])) ?>">Pay now</a>
              <?php endif; ?>
            </div>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <!-- Recent activity -->
  <div class="col-lg-5">
    <div class="card h-100">
      <div class="card-body p-4">
        <div class="d-flex justify-content-between align-items-center mb-3">
          <h2 class="h6 fw-semibold mb-0">Recent bookings</h2>
          <a class="small" href="<?= e(base_url('customer/bookings.php')) ?>">View all</a>
        </div>

        <?php if (!$recent): ?>
          <p class="text-muted-2 small mb-0">No bookings yet.</p>
        <?php else: ?>
          <div class="d-grid gap-2">
            <?php foreach ($recent as $r): ?>
              <a class="text-decoration-none d-flex gap-2 align-items-center p-2 rounded-2 border"
                 href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">
                <?= avatar($r['provider_name'], 'sm') ?>
                <div class="flex-grow-1 min-w-0">
                  <div class="small fw-semibold text-dark text-truncate"><?= e($r['service_name']) ?></div>
                  <div class="small text-muted-2"><?= e(nice_date($r['booking_date'])) ?> · <?= e($r['provider_name']) ?></div>
                </div>
                <?= booking_status_badge($r['status']) ?>
              </a>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>

        <hr>
        <div class="d-flex flex-wrap gap-2">
          <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('customer/payments.php')) ?>">Payment history</a>
          <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('complaint.php')) ?>">Raise complaint</a>
          <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('profile.php')) ?>">My profile</a>
        </div>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
