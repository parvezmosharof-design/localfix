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
$hasLiveCols = localfix_column_exists('provider_profiles', 'is_online');
$isOnline = $hasLiveCols && !empty($profile['is_online']);

// Combine stats, earnings, unpaid work, rating, and service count into ONE query.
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

$requestsSt = $pdo->prepare(
    "SELECT b.id, b.booking_date, b.booking_time, b.estimated_price, b.address, b.status,
            s.name AS service_name, u.name AS customer_name
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN users u    ON u.id = b.customer_id
      WHERE b.provider_id = ? AND b.status = 'pending'
      ORDER BY b.booking_date, b.booking_time
      LIMIT 6"
);
$requestsSt->execute([$pid]);
$requests = $requestsSt->fetchAll();

$todaySt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, u.name AS customer_name, u.phone AS customer_phone,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s ON s.id = b.service_id
       JOIN users u    ON u.id = b.customer_id
      WHERE b.provider_id = ? AND b.status IN ('confirmed','in_progress')
      ORDER BY b.booking_date, b.booking_time
      LIMIT 8"
);
$todaySt->execute([$pid]);
$activeJobs = $todaySt->fetchAll();

$firstName  = explode(' ', current_user()['name'])[0];
$isVerified = $profile['verification_status'] === 'verified';
$page_title = 'Provider Dashboard';
$breadcrumbs = [['label' => 'Provider dashboard']];
include __DIR__ . '/../includes/header.php';
?>

<?php if (!$isVerified): ?>
  <div class="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
    <span>
      <b>Verification: <?= e($profile['verification_status']) ?>.</b>
      <?= $profile['verification_status'] === 'pending'
          ? 'Add your national ID to finish verification.'
          : e($profile['rejection_reason'] ?: 'Update your profile to be reviewed again.') ?>
    </span>
    <a class="btn btn-sm btn-dark" href="<?= e(base_url('profile.php')) ?>">Update profile</a>
  </div>
<?php endif; ?>

<!-- Prominent Pathao-style Go Online / Share Location Control -->
<div class="card p-3 p-md-4 mb-4" data-provider-online-widget data-endpoint="<?= e(base_url('provider/live_status.php')) ?>">
  <div class="d-flex justify-content-between align-items-center flex-wrap gap-3">
    <div>
      <div class="d-flex align-items-center gap-2 mb-1">
        <h1 class="h4 page-title mb-0">Hello, <?= e($firstName) ?></h1>
        <span class="lf-online-pill <?= $isOnline ? 'is-online' : 'is-offline' ?>" data-online-pill>
          <span class="lf-dot-live" aria-hidden="true"></span>
          <span data-online-pill-text data-i18n="<?= $isOnline ? 'Online' : 'Offline' ?>"><?= e(lf_t($isOnline ? 'Online' : 'Offline')) ?></span>
        </span>
      </div>
      <div class="small text-muted-2" data-online-hint>
        <?= $hasLiveCols
            ? 'Turn Online to broadcast your live location for nearby customers.'
            : 'Run the live-map SQL migration in Supabase to enable live location sharing.' ?>
      </div>
    </div>

    <div class="d-flex align-items-center gap-3 flex-wrap">
      <form data-online-form class="d-flex align-items-center gap-2 m-0">
        <?= csrf_field() ?>
        <div class="form-check form-switch m-0">
          <input class="form-check-input" type="checkbox" role="switch" id="proOnlineSwitch"
                 data-online-toggle<?= $isOnline ? ' checked' : '' ?><?= !$hasLiveCols ? ' disabled' : '' ?>>
          <label class="form-check-label fw-semibold small" for="proOnlineSwitch" data-i18n="Go Online / Share Location">
            <?= e(lf_t('Go Online / Share Location')) ?>
          </label>
        </div>
      </form>
      <?php if ($hasLiveCols): ?>
        <button type="button" class="btn btn-sm btn-outline-primary" data-share-live-loc data-i18n="Share Live Location">
          📍 <?= e(lf_t('Share Live Location')) ?>
        </button>
      <?php endif; ?>
    </div>
  </div>
</div>

<!-- Compact Stats -->
<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['📥', 'primary',  (int)$stats['pending'],   'New requests', 'provider/bookings.php?filter=pending'],
      ['⚡', 'warning',  (int)$stats['active'],    'In progress',  'provider/bookings.php?filter=active'],
      ['✅', 'success',  (int)$stats['completed'], 'Completed',    'provider/bookings.php?filter=completed'],
      ['💰', 'dark',     money_short($earned),     'Earned',       'provider/bookings.php?filter=completed'],
  ];
  foreach ($cards as [$icon, $color, $value, $label, $url]): ?>
    <div class="col-6 col-lg-3">
      <a class="text-decoration-none" href="<?= e(base_url($url)) ?>">
        <div class="card stat-card p-3 card-hover h-100">
          <span class="stat-icon bg-<?= e($color) ?>-subtle"><?= e($icon) ?></span>
          <div>
            <div class="stat-value"><?= e((string)$value) ?></div>
            <div class="stat-label" data-i18n="<?= e($label) ?>"><?= e(lf_t($label)) ?></div>
          </div>
        </div>
      </a>
    </div>
  <?php endforeach; ?>
</div>

<!-- Incoming Requests (Prominent top block with 1-click Accept/Decline) -->
<?php if ($requests): ?>
  <div class="card p-4 mb-4 border-primary-subtle">
    <div class="d-flex justify-content-between align-items-center mb-3">
      <h2 class="h6 fw-semibold mb-0" data-i18n="Incoming requests"><?= e(lf_t('Incoming requests')) ?> (<?= count($requests) ?>)</h2>
      <a class="small" href="<?= e(base_url('provider/bookings.php?filter=pending')) ?>" data-i18n="All bookings"><?= e(lf_t('All bookings')) ?> →</a>
    </div>
    <div class="d-grid gap-2">
      <?php foreach ($requests as $r): ?>
        <div class="p-3 rounded-3 border d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div class="min-w-0">
            <a class="fw-semibold text-decoration-none d-block" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">
              <?= e($r['service_name']) ?> · <?= e(money($r['estimated_price'])) ?>
            </a>
            <div class="small text-muted-2">
              <?= e($r['customer_name']) ?> · <?= e(nice_date($r['booking_date'], 'D d M')) ?> at <?= e(nice_time($r['booking_time'])) ?>
            </div>
          </div>
          <div class="d-flex gap-2">
            <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
              <input type="hidden" name="from_dashboard" value="1">
              <button class="btn btn-sm btn-success" name="to_status" value="confirmed" data-i18n="Accept"><?= e(lf_t('Accept')) ?></button>
            </form>
            <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline" data-confirm="Decline this booking request?">
              <?= csrf_field() ?>
              <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
              <input type="hidden" name="from_dashboard" value="1">
              <button class="btn btn-sm btn-outline-danger" name="to_status" value="rejected" data-i18n="Decline"><?= e(lf_t('Decline')) ?></button>
            </form>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
<?php endif; ?>

<!-- Clean Tabs for Active Schedule vs Secondary Earnings & Profile -->
<ul class="nav nav-pills mb-3 gap-2" role="tablist">
  <li class="nav-item" role="presentation">
    <button class="nav-link active" data-bs-toggle="pill" data-bs-target="#pro-schedule" type="button" role="tab">
      <span data-i18n="Today's schedule"><?= e(lf_t("Today's schedule")) ?></span> (<?= count($activeJobs) ?>)
    </button>
  </li>
  <li class="nav-item" role="presentation">
    <button class="nav-link" data-bs-toggle="pill" data-bs-target="#pro-more" type="button" role="tab" data-i18n="Details & Support">
      <?= e(lf_t('Details & Support')) ?>
    </button>
  </li>
</ul>

<div class="tab-content">
  <div class="tab-pane fade show active" id="pro-schedule" role="tabpanel">
    <div class="card p-4">
      <?php if (!$activeJobs): ?>
        <p class="small text-muted-2 mb-0">No active jobs right now.</p>
      <?php else: ?>
        <div class="d-grid gap-3">
          <?php foreach ($activeJobs as $j): ?>
            <div class="border rounded-3 p-3">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <a class="fw-semibold text-decoration-none" href="<?= e(base_url('booking.php?id=' . (int)$j['id'])) ?>">
                    <?= e(nice_date($j['booking_date'], 'd M')) ?> · <?= e(nice_time($j['booking_time'])) ?> · <?= e($j['service_name']) ?>
                  </a>
                  <div class="small text-muted-2"><?= e($j['customer_name']) ?> · <?= e(money($j['estimated_price'])) ?></div>
                </div>
                <?= booking_status_badge($j['status'], !empty($j['has_dispute'])) ?>
              </div>
              <div class="mb-2"><?= render_booking_stepper($j, !empty($j['has_dispute']), true) ?></div>
              <div class="d-flex justify-content-between align-items-center gap-2">
                <a class="small text-decoration-none" href="<?= e(base_url('booking.php?id=' . (int)$j['id'])) ?>" data-i18n="Booking Inbox">
                  <?= e(lf_t('Booking Inbox')) ?> &amp; Map →
                </a>
                <?php if ($j['status'] === 'confirmed'): ?>
                  <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$j['id'] ?>">
                    <input type="hidden" name="from_dashboard" value="1">
                    <button class="btn btn-sm btn-primary" name="to_status" value="in_progress" data-i18n="Start work"><?= e(lf_t('Start work')) ?></button>
                  </form>
                <?php elseif ($j['status'] === 'in_progress'): ?>
                  <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$j['id'] ?>">
                    <input type="hidden" name="from_dashboard" value="1">
                    <button class="btn btn-sm btn-success" name="to_status" value="completed" data-i18n="Mark completed"><?= e(lf_t('Mark completed')) ?></button>
                  </form>
                <?php endif; ?>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
  </div>

  <div class="tab-pane fade" id="pro-more" role="tabpanel">
    <div class="row g-4">
      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <h2 class="h6 fw-semibold mb-3">Earnings summary</h2>
          <dl class="kv"><dt>Paid (<?= $paidCount ?> invoices)</dt><dd class="fw-semibold text-success"><?= e(money($earned)) ?></dd></dl>
          <dl class="kv"><dt>Unpaid completed work</dt><dd class="fw-semibold"><?= e(money($outstanding)) ?></dd></dl>
          <?php if ($refunded > 0): ?><dl class="kv"><dt>Refunded</dt><dd class="text-danger">-<?= e(money($refunded)) ?></dd></dl><?php endif; ?>
          <div class="d-flex gap-2 mt-3">
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider/bookings.php?filter=unpaid')) ?>">Unpaid jobs</a>
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider/bookings.php')) ?>">All bookings</a>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card p-4 h-100">
          <div class="d-flex gap-3 align-items-center mb-3">
            <?= avatar(current_user()['name'], 'lg') ?>
            <div>
              <div class="fw-semibold"><?= e(current_user()['name']) ?></div>
              <div><?= rating_summary($rating['avg_rating'], (int)$rating['review_count']) ?></div>
            </div>
          </div>
          <div class="d-flex flex-wrap gap-2 mb-2">
            <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('profile.php')) ?>">Profile &amp; area pins</a>
            <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('provider/services.php')) ?>" data-i18n="My services"><?= e(lf_t('My services')) ?> (<?= $serviceCount ?>)</a>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
