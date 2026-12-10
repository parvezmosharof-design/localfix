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

$s = $pdo->prepare(
    "SELECT COUNT(*) AS total,
            COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0)                        AS pending,
            COALESCE(SUM(CASE WHEN status IN ('confirmed','in_progress') THEN 1 ELSE 0 END), 0)     AS active,
            COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0)                      AS completed
       FROM bookings WHERE provider_id = ?"
);
$s->execute([$pid]);
$stats = $s->fetch();

$earn = $pdo->prepare(
    "SELECT COALESCE(SUM(CASE WHEN p.status = 'paid' THEN p.amount ELSE 0 END), 0) AS earned,
            COALESCE(SUM(CASE WHEN p.status = 'refunded' THEN p.amount ELSE 0 END), 0) AS refunded,
            COALESCE(SUM(CASE WHEN p.status = 'paid' THEN 1 ELSE 0 END), 0) AS paid_count
       FROM payments p
       JOIN bookings b ON b.id = p.booking_id
      WHERE b.provider_id = ?"
);
$earn->execute([$pid]);
$earnRow = $earn->fetch() ?: [];
$earned    = (float)($earnRow['earned'] ?? 0);
$refunded  = (float)($earnRow['refunded'] ?? 0);
$paidCount = (int)($earnRow['paid_count'] ?? 0);

$owed = $pdo->prepare(
    "SELECT COALESCE(SUM(b.estimated_price),0)
       FROM bookings b
      WHERE b.provider_id = ? AND b.status = 'completed' AND b.payment_status = 'unpaid'"
);
$owed->execute([$pid]);
$outstanding = (float)$owed->fetchColumn();

$ratingSt = $pdo->prepare("SELECT COALESCE(AVG(rating),0) AS avg_rating, COUNT(*) AS review_count FROM reviews WHERE provider_id = ?");
$ratingSt->execute([$pid]);
$rating = $ratingSt->fetch();

$svcCount = $pdo->prepare("SELECT COUNT(*) FROM provider_services WHERE provider_id = ?");
$svcCount->execute([$pid]);
$serviceCount = (int)$svcCount->fetchColumn();

$todaySt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, s.duration_minutes, u.name AS customer_name, u.phone AS customer_phone,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s  ON s.id = b.service_id
       JOIN users u     ON u.id = b.customer_id
      WHERE b.provider_id = ? AND b.booking_date = CURRENT_DATE
        AND b.status IN ('confirmed','in_progress')
      ORDER BY b.booking_time"
);
$todaySt->execute([$pid]);
$today = $todaySt->fetchAll();

$requestsSt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, u.name AS customer_name,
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
  <div class="alert alert-warning d-flex justify-content-between align-items-start flex-wrap gap-2">
    <div>
      <b>Your account is <?= e($profile['verification_status']) ?>.</b>
      <?php if ($profile['verification_status'] === 'pending'): ?>
        Customers cannot find or book you until an admin approves your application.
        Check that your national ID is filled in.
      <?php else: ?>
        <?= e($profile['rejection_reason'] ?: 'Please update your profile and contact support to be reviewed again.') ?>
      <?php endif; ?>
    </div>
    <a class="btn btn-sm btn-dark" href="<?= e(base_url('profile.php')) ?>">Update profile</a>
  </div>
<?php endif; ?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
  <div>
    <h1 class="h3 page-title mb-1">Hello, <?= e($firstName) ?> 👋</h1>
    <p class="text-muted-2 mb-0">
      <?php if ($isVerified): ?>
        <?= $stats['pending'] > 0
            ? e($stats['pending']) . ' new request' . ($stats['pending'] === 1 ? '' : 's') . ' waiting for you.'
            : 'No new requests. You are all caught up.' ?>
      <?php else: ?>
        Finish your profile to start receiving bookings.
      <?php endif; ?>
    </p>
  </div>
  <div class="d-flex gap-2">
    <a class="btn btn-outline-secondary" href="<?= e(base_url('provider/services.php')) ?>">Manage services</a>
    <a class="btn btn-primary" href="<?= e(base_url('provider/bookings.php')) ?>">All bookings</a>
  </div>
</div>

<!-- Stats -->
<div class="row g-3 mb-4">
  <?php
  $cards = [
      ['📥', 'primary',  (int)$stats['pending'],   'New requests',   'provider/bookings.php?filter=pending'],
      ['⚡', 'warning',  (int)$stats['active'],    'Jobs in progress','provider/bookings.php?filter=active'],
      ['✅', 'success',  (int)$stats['completed'], 'Jobs completed', 'provider/bookings.php?filter=completed'],
      ['💰', 'dark',     e(money_short($earned)), 'Earnings',        'provider/bookings.php?filter=completed'],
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

<?php if ($outstanding > 0): ?>
  <div class="alert alert-info d-flex justify-content-between align-items-center flex-wrap gap-2">
    <span><b><?= e(money($outstanding)) ?></b> of completed work is still awaiting payment from customers.</span>
    <a class="btn btn-sm btn-outline-dark" href="<?= e(base_url('provider/bookings.php?filter=unpaid')) ?>">View unpaid jobs</a>
  </div>
<?php endif; ?>

<div class="row g-4">
  <!-- Today's schedule -->
  <div class="col-lg-7">
    <div class="card h-100">
      <div class="card-body p-4">
        <h2 class="h6 fw-semibold mb-3">Today's schedule</h2>

        <?php if (!$today): ?>
          <div class="empty-state py-4">
            <div class="empty-icon">🗓️</div>
            <h5>No jobs booked for today</h5>
            <p>Accepted jobs for today will appear here with the customer's address and phone number.</p>
          </div>
        <?php else: ?>
          <div class="d-grid gap-2">
            <?php foreach ($today as $j): ?>
              <div class="border rounded-3 p-3">
                <div class="d-flex justify-content-between align-items-start gap-2 flex-wrap mb-2">
                  <div>
                    <div class="fw-semibold"><?= e(nice_time($j['booking_time'])) ?> · <?= e($j['service_name']) ?></div>
                    <div class="small text-muted-2"><?= e($j['customer_name']) ?> · <?= e(money($j['estimated_price'])) ?></div>
                  </div>
                  <?= booking_status_badge($j['status'], !empty($j['has_dispute'])) ?>
                </div>
                <div class="mb-2"><?= render_booking_stepper($j, !empty($j['has_dispute']), true) ?></div>
                <div class="d-flex flex-wrap gap-2 mt-2">
                  <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . (int)$j['id'])) ?>">Full details</a>
                  <?php if ($j['customer_phone']): ?>
                    <a class="btn btn-sm btn-outline-secondary" href="tel:<?= e($j['customer_phone']) ?>">Call</a>
                  <?php endif; ?>
                  <?php if ($j['status'] === 'confirmed'): ?>
                    <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline">
                      <?= csrf_field() ?>
                      <input type="hidden" name="id" value="<?= (int)$j['id'] ?>">
                      <input type="hidden" name="from_dashboard" value="1">
                      <button class="btn btn-sm btn-primary" name="to_status" value="in_progress">Start work</button>
                    </form>
                  <?php elseif ($j['status'] === 'in_progress'): ?>
                    <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline">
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

        <?php if ($requests): ?>
          <hr>
          <h3 class="h6 fw-semibold mb-2">Waiting for your response</h3>
          <div class="d-grid gap-2">
            <?php foreach ($requests as $r): ?>
              <div class="p-3 rounded-3 border d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div class="min-w-0">
                  <div class="small fw-semibold text-dark text-truncate">
                    <a class="text-decoration-none text-dark" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>"><?= e($r['service_name']) ?></a>
                    <?= booking_status_badge($r['status'], !empty($r['has_dispute'])) ?>
                  </div>
                  <div class="small text-muted-2">
                    <?= e($r['customer_name']) ?> · <?= e(nice_date($r['booking_date'], 'D d M')) ?> at <?= e(nice_time($r['booking_time'])) ?> · <?= e(money($r['estimated_price'])) ?>
                  </div>
                </div>
                <div class="d-flex flex-wrap gap-1">
                  <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                    <input type="hidden" name="from_dashboard" value="1">
                    <button class="btn btn-sm btn-success" name="to_status" value="confirmed">Accept</button>
                  </form>
                  <form method="post" action="<?= e(base_url('provider/bookings.php')) ?>" class="d-inline" data-confirm="Decline this booking request?">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int)$r['id'] ?>">
                    <input type="hidden" name="from_dashboard" value="1">
                    <button class="btn btn-sm btn-outline-danger" name="to_status" value="rejected">Decline</button>
                  </form>
                  <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('booking.php?id=' . (int)$r['id'])) ?>">Details</a>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <!-- Business snapshot -->
  <div class="col-lg-5">
    <div class="card p-4 mb-4">
      <h2 class="h6 fw-semibold mb-3">Digital earnings summary</h2>
      <dl class="kv">
        <dt>Collected (<?= $paidCount ?> invoices)</dt>
        <dd class="fw-semibold text-success"><?= e(money($earned)) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Awaiting customer payment</dt>
        <dd class="fw-semibold <?= $outstanding > 0 ? 'text-warning-emphasis' : '' ?>"><?= e(money($outstanding)) ?></dd>
      </dl>
      <?php if ($refunded > 0): ?>
        <dl class="kv">
          <dt>Refunded</dt>
          <dd class="text-danger">-<?= e(money($refunded)) ?></dd>
        </dl>
      <?php endif; ?>
      <div class="d-flex gap-2 mt-3">
        <a class="btn btn-sm btn-outline-secondary flex-grow-1" href="<?= e(base_url('provider/bookings.php?filter=unpaid')) ?>">Unpaid jobs</a>
        <a class="btn btn-sm btn-outline-secondary flex-grow-1" href="<?= e(base_url('provider/bookings.php?filter=completed')) ?>">Completed jobs</a>
      </div>
    </div>

    <div class="card">
      <div class="card-body p-4">
        <h2 class="h6 fw-semibold mb-3">Your public profile</h2>

        <div class="d-flex gap-3 align-items-center mb-3">
          <?= avatar(current_user()['name'], 'lg') ?>
          <div class="min-w-0">
            <div class="fw-semibold"><?= e(current_user()['name']) ?></div>
            <div><?= rating_summary($rating['avg_rating'], (int)$rating['review_count']) ?></div>
          </div>
        </div>

        <?php if ($isVerified && $serviceCount > 0): ?>
          <a class="btn btn-sm btn-outline-secondary w-100 mb-3" href="<?= e(base_url('provider.php?id=' . $pid)) ?>">
            Preview my public profile
          </a>
        <?php endif; ?>

        <div class="form-section-title">Checklist</div>
        <div class="d-grid gap-2">
          <?php
          $checks = [
              [$isVerified, 'Account verified', 'Customers can find you in search', 'profile.php'],
              [$serviceCount > 0, $serviceCount . ' service(s) listed', 'Set the services you offer and your prices', 'provider/services.php'],
              [(int)$profile['experience_years'] > 0, 'Experience filled in', 'Helps customers choose', 'profile.php'],
              [!empty($profile['service_area']), 'Service area set', 'Customers filter by area', 'profile.php'],
              [mb_strlen((string)$profile['bio']) > 40, 'Bio written', 'At least a couple of sentences', 'profile.php'],
              [!empty($profile['id_number']), 'National ID added', 'Required for verification', 'profile.php'],
          ];
          foreach ($checks as [$done, $title, $note, $url]): ?>
            <a class="d-flex gap-2 align-items-start text-decoration-none p-2 rounded-2 border" href="<?= e(base_url($url)) ?>">
              <span class="<?= $done ? 'text-success' : 'text-muted' ?>"><?= $done ? '✅' : '⬜' ?></span>
              <span class="min-w-0">
                <span class="d-block small fw-semibold text-dark"><?= e($title) ?></span>
                <span class="d-block small text-muted-2"><?= e($note) ?></span>
              </span>
            </a>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
