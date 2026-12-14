<?php
require __DIR__ . '/../config/database.php';
require_role('customer');

$uid = (int)current_user()['id'];
$me  = current_user();

// Consolidate headline stats, billing totals, and customer address into ONE SQL round-trip.
$summarySt = $pdo->prepare(
    "SELECT
        (SELECT COUNT(*) FROM bookings WHERE customer_id = ?) AS total,
        (SELECT COUNT(*) FROM bookings WHERE customer_id = ? AND status IN ('pending','confirmed','in_progress')) AS active,
        (SELECT COUNT(*) FROM bookings WHERE customer_id = ? AND status = 'completed') AS completed,
        (SELECT COUNT(*) FROM bookings WHERE customer_id = ? AND payment_status = 'unpaid' AND status IN ('confirmed','in_progress','completed')) AS unpaid_cnt,
        (SELECT COUNT(*) FROM bookings b LEFT JOIN reviews r ON r.booking_id = b.id WHERE b.customer_id = ? AND b.status = 'completed' AND r.id IS NULL) AS to_review_cnt,
        COALESCE((SELECT SUM(CASE WHEN p.status = 'paid' THEN p.amount ELSE 0 END) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.customer_id = ?), 0) AS paid_total,
        COALESCE((SELECT SUM(CASE WHEN p.status = 'refunded' THEN p.amount ELSE 0 END) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.customer_id = ?), 0) AS refunded_total,
        COALESCE((SELECT COUNT(*) FROM payments p JOIN bookings b ON b.id = p.booking_id WHERE b.customer_id = ? AND p.status = 'paid'), 0) AS paid_count,
        (SELECT cp.address FROM customer_profiles cp WHERE cp.user_id = ? LIMIT 1) AS address,
        (SELECT cp.city FROM customer_profiles cp WHERE cp.user_id = ? LIMIT 1) AS city"
);
$summarySt->execute([$uid, $uid, $uid, $uid, $uid, $uid, $uid, $uid, $uid, $uid]);
$sum = $summarySt->fetch() ?: [];

$stats = [
    'total'     => (int)($sum['total'] ?? 0),
    'active'    => (int)($sum['active'] ?? 0),
    'completed' => (int)($sum['completed'] ?? 0),
];
$unpaid        = (int)($sum['unpaid_cnt'] ?? 0);
$toReview      = (int)($sum['to_review_cnt'] ?? 0);
$spent         = (float)($sum['paid_total'] ?? 0);
$refundedTotal = (float)($sum['refunded_total'] ?? 0);
$paidCount     = (int)($sum['paid_count'] ?? 0);
$hasAddress    = !empty($sum['address']) || !empty($sum['city']);

$nextSt = $pdo->prepare(
    "SELECT b.*, s.name AS service_name, u.name AS provider_name, u.phone AS provider_phone,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u              ON u.id = pp.user_id
      WHERE b.customer_id = ?
        AND b.status IN ('pending','confirmed','in_progress')
        AND (b.booking_date > CURRENT_DATE OR (b.booking_date = CURRENT_DATE AND b.booking_time >= LOCALTIME))
      ORDER BY b.booking_date, b.booking_time
      LIMIT 1"
);
$nextSt->execute([$uid]);
$next = $nextSt->fetch();

$recentSt = $pdo->prepare(
    "SELECT b.id, b.booking_date, b.status, s.name AS service_name, u.name AS provider_name,
            EXISTS (SELECT 1 FROM complaints cp WHERE cp.booking_id = b.id AND cp.status IN ('open', 'investigating')) AS has_dispute
       FROM bookings b
       JOIN services s           ON s.id = b.service_id
       JOIN provider_profiles pp ON pp.id = b.provider_id
       JOIN users u              ON u.id = pp.user_id
      WHERE b.customer_id = ?
      ORDER BY b.created_at DESC
      LIMIT 5"
);
$recentSt->execute([$uid]);
$recent = $recentSt->fetchAll();

$favEnabled = localfix_table_exists('favorite_providers');
$favProviders = [];
if ($favEnabled) {
    $favSt = $pdo->prepare(
        "SELECT pp.id, pp.service_area, pp.city, u.name,
                (SELECT COALESCE(AVG(r.rating),0) FROM reviews r WHERE r.provider_id = pp.id) AS rating,
                (SELECT COUNT(*) FROM reviews r WHERE r.provider_id = pp.id) AS review_count,
                (SELECT MIN(ps.price) FROM provider_services ps JOIN services sv ON sv.id = ps.service_id AND sv.status = 'active' WHERE ps.provider_id = pp.id) AS min_price
           FROM favorite_providers fp
           JOIN provider_profiles pp ON pp.id = fp.provider_id
           JOIN users u ON u.id = pp.user_id
          WHERE fp.customer_id = ?
            AND pp.verification_status = 'verified'
            AND u.status = 'active' AND u.role = 'provider'
          ORDER BY fp.created_at DESC
          LIMIT 4"
    );
    $favSt->execute([$uid]);
    $favProviders = $favSt->fetchAll();
}

$firstName = explode(' ', $me['name'])[0];
$hour      = (int)date('G');
$greeting  = $hour < 12 ? 'Good morning' : ($hour < 18 ? 'Good afternoon' : 'Good evening');

$page_title = 'Dashboard';
$breadcrumbs = [['label' => 'Dashboard']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
  <div>
    <h1 class="h3 page-title mb-1"><?= e($greeting) ?>, <?= e($firstName) ?></h1>
    <p class="text-muted-2 mb-0">Here is what needs your attention today.</p>
  </div>
  <div class="d-flex gap-2 flex-wrap w-100 w-md-auto">
    <a class="btn btn-outline-primary btn-touch flex-grow-1 flex-md-grow-0" href="<?= e(base_url('book.php')) ?>">
      📍 <span data-i18n="Find nearby providers on the map"><?= e(lf_t('Find nearby providers on the map')) ?></span>
    </a>
    <a class="btn btn-primary btn-touch flex-grow-1 flex-md-grow-0" href="<?= e(base_url('services.php')) ?>" data-i18n="+ Book a service"><?= e(lf_t('+ Book a service')) ?></a>
  </div>
</div>

<?php if (!$hasAddress): ?>
  <div class="alert alert-warning d-flex justify-content-between align-items-center flex-wrap gap-2">
    <span>Add your service address so pros know where to come.</span>
    <a class="btn btn-sm btn-dark" href="<?= e(base_url('profile.php')) ?>">Add address</a>
  </div>
<?php endif; ?>

<!-- Compact Stats -->
<div class="row g-2 g-md-3 mb-4">
  <?php
  $cards = [
      ['📋', 'primary',  (int)$stats['total'],     'Total bookings', 'customer/bookings.php'],
      ['⚡', 'warning',  (int)$stats['active'],    'Active now',     'customer/bookings.php?filter=active'],
      ['✅', 'success',  (int)$stats['completed'], 'Completed',      'customer/bookings.php?filter=completed'],
      ['💳', 'dark',     money_short($spent),      'Total spent',    'customer/payments.php'],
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

<?php if ($unpaid > 0 || $toReview > 0): ?>
  <div class="alert alert-light border d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
    <span class="small">
      <?php if ($unpaid > 0): ?><strong><?= $unpaid ?></strong> unpaid booking<?= $unpaid === 1 ? '' : 's' ?><?= $toReview > 0 ? ' · ' : '' ?><?php endif; ?>
      <?php if ($toReview > 0): ?><strong><?= $toReview ?></strong> waiting for your review<?php endif; ?>
    </span>
    <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url($unpaid > 0 ? 'customer/bookings.php?filter=active' : 'customer/bookings.php?filter=completed')) ?>">
      <?= $unpaid > 0 ? 'Pay due booking' : 'Leave a review' ?>
    </a>
  </div>
<?php endif; ?>

<!-- Primary Highlight: Next Appointment -->
<div class="card p-4 mb-4">
  <div class="d-flex justify-content-between align-items-center mb-3">
    <h2 class="h6 fw-semibold mb-0" data-i18n="Next appointment"><?= e(lf_t('Next appointment')) ?></h2>
    <a class="small" href="<?= e(base_url('customer/bookings.php')) ?>" data-i18n="All bookings →"><?= e(lf_t('All bookings →')) ?></a>
  </div>

  <?php if (!$next): ?>
    <div class="text-center py-3">
      <p class="text-muted-2 mb-3">You have no upcoming appointments scheduled.</p>
      <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">Browse services</a>
    </div>
  <?php else: ?>
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
      <div>
        <div class="fw-semibold"><?= e($next['service_name']) ?> · <?= e(money($next['estimated_price'])) ?></div>
        <div class="small text-muted-2">
          With <?= e($next['provider_name']) ?> ·
          <?= $next['booking_date'] === date('Y-m-d') ? 'Today' : e(nice_date($next['booking_date'], 'D, d M Y')) ?>
          at <?= e(nice_time($next['booking_time'])) ?>
        </div>
      </div>
      <div class="d-flex align-items-center gap-2">
        <?= booking_status_badge($next['status'], !empty($next['has_dispute'])) ?>
        <?php if (is_payable($next)): ?>
          <a class="btn btn-success btn-touch px-3" href="<?= e(base_url('payment.php?booking=' . (int)$next['id'])) ?>" data-i18n="Pay now"><?= e(lf_t('Pay now')) ?></a>
        <?php else: ?>
          <a class="btn btn-primary btn-touch px-3" href="<?= e(base_url('booking.php?id=' . (int)$next['id'])) ?>" data-i18n="View booking"><?= e(lf_t('View booking')) ?></a>
        <?php endif; ?>
      </div>
    </div>
    <?= render_booking_stepper($next, !empty($next['has_dispute']), false) ?>
  <?php endif; ?>
</div>

<!-- Secondary Tabs -->
<ul class="nav nav-pills mb-3 gap-2" role="tablist">
  <li class="nav-item" role="presentation">
    <button class="nav-link active" data-bs-toggle="pill" data-bs-target="#cust-recent" type="button" role="tab">
      Recent bookings (<?= count($recent) ?>)
    </button>
  </li>
  <?php if ($favEnabled): ?>
    <li class="nav-item" role="presentation">
      <button class="nav-link" data-bs-toggle="pill" data-bs-target="#cust-favs" type="button" role="tab">
        ♥ Saved pros (<?= count($favProviders) ?>)
      </button>
    </li>
  <?php endif; ?>
  <li class="nav-item" role="presentation">
    <button class="nav-link" data-bs-toggle="pill" data-bs-target="#cust-billing" type="button" role="tab">
      Billing &amp; help
    </button>
  </li>
</ul>

<div class="tab-content">
  <div class="tab-pane fade show active" id="cust-recent" role="tabpanel">
    <div class="card p-3 p-md-4">
      <?php if (!$recent): ?>
        <p class="small text-muted-2 mb-0">No bookings yet.</p>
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
              <?= booking_status_badge($r['status'], !empty($r['has_dispute'])) ?>
            </a>
          <?php endforeach; ?>
        </div>
      <?php endif; ?>
    </div>
  </div>

  <?php if ($favEnabled): ?>
    <div class="tab-pane fade" id="cust-favs" role="tabpanel">
      <div class="card p-4">
        <?php if (!$favProviders): ?>
          <p class="small text-muted-2 mb-3">You have not saved any providers yet.</p>
          <a class="btn btn-sm btn-primary" href="<?= e(base_url('providers.php')) ?>">Explore verified pros</a>
        <?php else: ?>
          <div class="row g-3">
            <?php foreach ($favProviders as $fp): ?>
              <div class="col-md-6 col-lg-3">
                <div class="border rounded-3 p-3 h-100 d-flex flex-column">
                  <div class="d-flex align-items-center gap-2 mb-2">
                    <?= avatar($fp['name'], 'sm') ?>
                    <div class="min-w-0">
                      <div class="small fw-semibold text-truncate"><?= e($fp['name']) ?></div>
                      <div class="small text-muted-2">
                        📍 <?= e($fp['service_area'] ?: ($fp['city'] ?: 'Dhaka')) ?>
                        · <?= (int)$fp['review_count'] > 0 ? '★ ' . e(number_format((float)$fp['rating'], 1)) : 'New' ?>
                      </div>
                    </div>
                  </div>
                  <div class="mt-auto d-flex justify-content-between align-items-center gap-2 pt-2 border-top">
                    <span class="small fw-bold text-brand"><?= $fp['min_price'] !== null ? 'From ' . e(money_short($fp['min_price'])) : 'Verified' ?></span>
                    <a class="btn btn-sm btn-primary" href="<?= e(base_url('provider.php?id=' . (int)$fp['id'])) ?>">Book now</a>
                  </div>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </div>
    </div>
  <?php endif; ?>

  <div class="tab-pane fade" id="cust-billing" role="tabpanel">
    <div class="card p-4">
      <dl class="kv">
        <dt>Paid invoices (<?= $paidCount ?>)</dt>
        <dd class="fw-semibold"><?= e(money($spent)) ?></dd>
      </dl>
      <dl class="kv">
        <dt>Awaiting payment</dt>
        <dd class="fw-semibold"><?= $unpaid ?> booking<?= $unpaid === 1 ? '' : 's' ?></dd>
      </dl>
      <?php if ($refundedTotal > 0): ?>
        <dl class="kv">
          <dt>Refunded</dt>
          <dd class="text-success fw-semibold"><?= e(money($refundedTotal)) ?></dd>
        </dl>
      <?php endif; ?>
      <div class="d-flex flex-wrap gap-2 mt-3">
        <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('customer/payments.php')) ?>">Payment history</a>
        <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('complaint.php')) ?>">Support &amp; complaints</a>
        <a class="btn btn-sm btn-outline-secondary" href="<?= e(base_url('profile.php')) ?>">Edit profile</a>
      </div>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
