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

// Combine bookings, earnings, unpaid work, rating, and service count into ONE query.
$aggSt = $pdo->prepare(
    "SELECT
        (SELECT COUNT(*) FROM bookings WHERE provider_id = ?) AS total,
        (SELECT COUNT(*) FROM bookings WHERE provider_id = ? AND status = 'pending') AS pending,
        (SELECT COUNT(*) FROM bookings WHERE provider_id = ? AND status IN ('confirmed','in_progress')) AS active,
        (SELECT COUNT(*) FROM bookings WHERE provider_id = ? AND status = 'completed') AS completed,
        COALESCE((SELECT SUM(CASE WHEN p.status = 'paid' THEN p.amount ELSE 0 END) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.provider_id = ?), 0) AS earned,
        COALESCE((SELECT SUM(CASE WHEN p.status = 'refunded' THEN p.amount ELSE 0 END) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.provider_id = ?), 0) AS refunded,
        COALESCE((SELECT COUNT(*) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.provider_id = ? AND p.status = 'paid'), 0) AS paid_count,
        COALESCE((SELECT SUM(estimated_price) FROM bookings WHERE provider_id = ? AND status = 'completed' AND payment_status = 'unpaid'), 0) AS outstanding,
        COALESCE((SELECT AVG(rating) FROM reviews WHERE provider_id = ?), 0) AS avg_rating,
        (SELECT COUNT(*) FROM reviews WHERE provider_id = ?) AS review_count,
        (SELECT COUNT(*) FROM provider_services WHERE provider_id = ?) AS service_count"
);
$aggSt->execute([$pid, $pid, $pid, $pid, $pid, $pid, $pid, $pid, $pid, $pid, $pid]);
$agg = $aggSt->fetch() ?: [];

$stats        = ['total' => (int)($agg['total'] ?? 0), 'pending' => (int)($agg['pending'] ?? 0), 'active' => (int)($agg['active'] ?? 0), 'completed' => (int)($agg['completed'] ?? 0)];
$earned       = (float)($agg['earned'] ?? 0);
$refunded     = (float)($agg['refunded'] ?? 0);
$paidCount    = (int)($agg['paid_count'] ?? 0);
$outstanding  = (float)($agg['outstanding'] ?? 0);
$rating       = ['avg_rating' => (float)($agg['avg_rating'] ?? 0), 'review_count' => (int)($agg['review_count'] ?? 0)];
$serviceCount = (int)($agg['service_count'] ?? 0);

$todaySt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, u.name AS customer_name, u.phone AS customer_phone,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN users u    ON u.id = b.customer_id
      WHERE b.provider_id = ? AND b.booking_date = CURRENT_DATE
        AND b.status IN ('confirmed','in_progress')
      ORDER BY b.booking_time"
);
$todaySt->execute([$pid]);
$today = $todaySt->fetchAll();

$requestsSt = $pdo->prepare(
    "SELECT b.id, b.booking_date, b.booking_time, b.estimated_price, b.status, s.name AS service_name, u.name AS customer_name,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN users u    ON u.id = b.customer_id
      WHERE b.provider_id = ? AND b.status = 'pending'
      ORDER BY b.booking_date, b.booking_time
      LIMIT 5"
);
$requestsSt->execute([$pid]);
$requests = $requestsSt->fetchAll();

$firstName  = explode(' ', current_user()['name'])[0];
$isVerified = $profile['verification_status'] === 'verified';
$page_title = 'Provider Dashboard';
$breadcrumbs = [['label' => 'Provider dashboard']];
include __DIR__ . '/../includes/header.php';
?>

<?php if (!$isVerified): ?>
  <div class="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2">
    <span>
      <b>Your account is <?= e($profile['verification_status']) ?>.</b>
      <?= $profile['verification_status'] === 'pending'
          ? 'Add your national ID to finish verification.'
          : e($profile['rejection_reason'] ?: 'Update your profile to be reviewed again.') ?>
    </span>
    <a class="btn btn-sm btn-dark" href="<?= e(base_url('profile.php')) ?>">Update profile</a>
  </div>
<?php endif; ?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
  <div>
    <h1 class="h3 page-title mb-1">Hello, <?= e($firstName) ?></h1>
    <p class="text-muted-2 mb-0">
      <?= $stats['pending'] > 0 ? e($stats['pending']) . ' new request' . ($stats['pending'] === 1 ? '' : 's') . ' waiting.' : 'All caught up.' ?>
    </p>
  </div>
  <div class="d-flex gap-2">
    <a class="btn btn-outline-secondary" href="<?= e(base_url('provider/services.php')) ?>">My services</a>
    <a class="btn btn-primary" href="<?= e(base_url('provider/bookings.php')) ?>">All bookings</a>
  </div>
</div>

<!-- Stats -->
<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['📥', 'primary',  (int)$stats['pending'],   'New requests',    'provider/bookings.php?filter=pending'],
      ['⚡', 'warning',  (int)$stats['active'],    'In progress',     'provider/bookings.php?filter=active'],
      ['✅', 'success',  (int)$stats['completed'], 'Completed',       'provider/bookings.php?filter=completed'],
      ['💰', 'dark',     money_short($earned),     'Earned',          'provider/bookings.php?filter=completed'],
  ];
  foreach ($cards as [$icon, $color, $value, $label, $url]): ?>
    <div class="col-6 col-lg-3">
      <a class="text-decoration-none" href="<?= e(base_url($url)) ?>">
        <div class="card stat-card p-3 card-hover h-100">
          <span class="stat-icon bg-<?= e($color) ?>-subtle"><?= e($icon) ?></span>
          <div>
            <div class="stat-value"><?= e((string)$value) ?></div>
            <div class="stat-label"><?= e($label) ?></div>
          </div>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<ul class="nav nav-pills mb-3 gap-2" role="tablist">
  <li class="nav-item" role="presentation">
    <button class="nav-link active" data-bs-toggle="pill" data-bs-target="#pro-work" type="button" role="tab">
      Today &amp; Requests (<?= count($today) + count($requests) ?>)
    </button>
  </li>
  <li class="nav-item" role="presentation">
    <button class="nav-link" data-bs-toggle="pill" data-bs-target="#pro-summary" type="button" role="tab">
      Earnings &amp; Profile
    </button>
  </li>
</ul>

<div class="tab-content">
  <div class="tab-pane fade show active" id="pro-work" role="tabpanel">
    <div class="row g-4">
      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <h2 class="h6 fw-semibold mb-3">Today's schedule</h2>
          <?php if (!$today): ?>
            <p class="small text-muted-2 mb-0">No jobs scheduled for today.</p>
          <?php else: ?>
            <div class="d-grid gap-3">
              <?php foreach ($today as $j): ?>
                <div class="border rounded-3 p-3">
                  <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                    <div>
                      <div class="fw-semibold"><?= e(nice_time($j['booking_time'])) ?> · <?= e($j['service_name']) ?></div>
                      <div class="small text-muted-2"><?= e($j['customer_name']) ?> · <?= e(money($j['estimated_price'])) ?></div>
                    </div>
                    <?= booking_status_badge($j['status'], !empty($j['has_dispute'])) ?>
                  </div>
                  <div class="mb-2"><?= render_booking_stepper($j, !empty($j['has_dispute']), true) ?></div>
                  <div class="d-flex justify-content-between align-items-center gap-2">
                    <a class="small text-decoration-none" href="<?= e(base_url('booking.php?id=' . (int)$j['id'])) ?>">Details →</a>
                    <?php if ($j['status'] === 'confirmed'): ?>
                      <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>">
                        <?= csrf_field() ?>
                        <input type="hidden" name="id" value="<?= (int)$j['id'] ?>">
                        <input type="hidden" name="from_dashboard" value="1">
                        <button class="btn btn-sm btn-primary" name="to_status" value="in_progress">Start work</button>
                      </form>
                    <?php elseif ($j['status'] === 'in_progress'): ?>
                      <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>">
                        <?= csrf_field() ?>
                        <input type="hidden" name="id" value="<?= (int)$j['id'] ?>">
                        <input type="hidden" name="from_dashboard" value="1">
                        <button class="btn btn-sm btn-success" name="to_status" value="completed">Mark completed</button>
                      </form>
                    <?php endif; ?>
                  </div>
                </div>
              <?php endforeach; ?>
            </div>
          <?php endif; ?>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h2 class="h6 fw-semibold mb-0">New requests</h2>
            <a class="small" href="<?= e(base_url('provider/bookings.php?filter=pending')) ?>">View all →</a>
          </div>
          <?php if (!$requests): ?>
            <p class="small text-muted-2 mb-0">No pending booking requests.</p>
          <?php else: ?>
            <div class="d-grid gap-2">
              <?php foreach ($requests as $r): ?>
                <div class="p-3 rounded-3 border d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div class="min-w-0">
                    <a class="small fw-semibold text-dark text-decoration-none d-block text-truncate"
                       href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">
                      <?= e($r['service_name']) ?> · <?= e(money($r['estimated_price'])) ?>
                    </a>
                    <div class="small text-muted-2">
                      <?= e($r['customer_name']) ?> · <?= e(nice_date($r['booking_date'], 'D d M')) ?> at <?= e(nice_time($r['booking_time'])) ?>
                    </div>
                  </div>
                  <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-flex gap-1">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                    <input type="hidden" name="from_dashboard" value="1">
                    <button class="btn btn-sm btn-success" name="to_status" value="confirmed">Accept</button>
                  </form>
                </div>
              <?php endforeach; ?>
            </div>
          <?php endif; ?>
        </div>
      </div>
    </div>
  </div>

  <div class="tab-pane fade" id="pro-summary" role="tabpanel">
    <div class="row g-4">
      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <h2 class="h6 fw-semibold mb-3">Digital earnings</h2>
          <dl class="kv">
            <dt>Collected (<?= $paidCount ?> invoices)</dt>
            <dd class="fw-semibold text-success"><?= e(money($earned)) ?></dd>
          </dl>
          <dl class="kv">
            <dt>Awaiting customer payment</dt>
            <dd class="fw-semibold"><?= e(money($outstanding)) ?></dd>
          </dl>
          <?php if ($refunded > 0): ?>
            <dl class="kv">
              <dt>Refunded</dt>
              <dd class="text-danger">-<?= e(money($refunded)) ?></dd>
            </dl>
          <?php endif; ?>
          <div class="d-flex gap-2 mt-3">
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider/bookings.php?filter=unpaid')) ?>">Unpaid jobs</a>
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider/bookings.php?filter=completed')) ?>">Completed jobs</a>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <div class="d-flex gap-3 align-items-center mb-3">
            <?= avatar(current_user()['name'], 'lg') ?>
            <div class="min-w-0">
              <div class="fw-semibold"><?= e(current_user()['name']) ?></div>
              <div><?= rating_summary($rating['avg_rating'], (int)$rating['review_count']) ?></div>
            </div>
          </div>
          <div class="d-flex flex-wrap gap-2 mb-3">
            <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('profile.php')) ?>">Edit profile &amp; map</a>
            <?php if ($isVerified && $serviceCount > 0): ?>
              <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider.php?id=' . $pid)) ?>">Public profile</a>
            <?php endif; ?>
          </div>
          <div class="small text-muted-2">
            Checklist: <?= $isVerified ? '✅ Verified' : '⬜ Pending verification' ?> · <?= $serviceCount ?> service(s) listed
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
