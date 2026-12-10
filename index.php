<?php
/**
 * LocalFix landing page (public, signed-out view).
 * Signed-in visitors go straight to their dashboard.
 */
require __DIR__ . '/config/database.php';

if (current_user()) {
    redirect(dashboard_url_for());
}

$page_title       = 'Book a Verified Local Pro in Dhaka';
$meta_description = 'Book verified electricians, plumbers, AC technicians and cleaners in Dhaka with LocalFix. See upfront prices, compare ratings, and pay only after the job is done.';
$main_class       = 'lf-landing';

$stats = [
    'pros'     => 0,
    'services' => 0,
    'jobs'     => 0,
    'rating'   => 0.0,
];
$cats         = [];
$featured     = [];
$topProviders = [];

try {
    // Single combined scalar query for headline stats (avoids 4 separate round-trips).
    $statRow = $pdo->query(
        "SELECT
            (SELECT COUNT(*) FROM provider_profiles pp JOIN users u ON u.id = pp.user_id
              WHERE pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider') AS pros,
            (SELECT COUNT(*) FROM services WHERE status = 'active') AS services,
            (SELECT COUNT(*) FROM bookings WHERE status = 'completed') AS jobs,
            COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM reviews), 0) AS rating"
    )->fetch();
    if ($statRow) {
        $stats = [
            'pros'     => (int)$statRow['pros'],
            'services' => (int)$statRow['services'],
            'jobs'     => (int)$statRow['jobs'],
            'rating'   => (float)$statRow['rating'],
        ];
    }

    $cats = $pdo->query(
        "SELECT c.id, c.name, c.icon, COUNT(s.id) AS service_count
           FROM service_categories c
           LEFT JOIN services s ON s.category_id = c.id AND s.status = 'active'
          GROUP BY c.id, c.name, c.icon, c.sort_order
          ORDER BY c.sort_order, c.name
          LIMIT 8"
    )->fetchAll();

    $featured = $pdo->query(
        "SELECT s.id, s.name, s.base_price,
                c.name AS category_name, c.icon,
                MIN(ps.price) AS from_price,
                COUNT(DISTINCT ps.provider_id) AS pro_count
           FROM services s
           JOIN service_categories c ON c.id = s.category_id
           JOIN provider_services ps ON ps.service_id = s.id
           JOIN provider_profiles pp ON pp.id = ps.provider_id
           JOIN users pu ON pu.id = pp.user_id
          WHERE s.status = 'active'
            AND pp.verification_status = 'verified'
            AND pu.status = 'active' AND pu.role = 'provider'
          GROUP BY s.id, s.name, s.base_price, c.name, c.icon
          ORDER BY pro_count DESC, from_price ASC, s.name ASC
          LIMIT 4"
    )->fetchAll();

    $topProviders = $pdo->query(
        "SELECT pp.id, u.name, pp.service_area, pp.city,
                COALESCE(AVG(r.rating), 0) AS rating,
                COUNT(r.id) AS review_count,
                (SELECT MIN(ps.price) FROM provider_services ps JOIN services sv ON sv.id = ps.service_id AND sv.status = 'active' WHERE ps.provider_id = pp.id) AS min_price
           FROM provider_profiles pp
           JOIN users u ON u.id = pp.user_id
           LEFT JOIN reviews r ON r.provider_id = pp.id
          WHERE pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'
          GROUP BY pp.id, u.name, pp.service_area, pp.city, pp.verified_at
          ORDER BY rating DESC, review_count DESC, pp.verified_at
          LIMIT 3"
    )->fetchAll();
} catch (Throwable $e) {
    error_log('[LocalFix] landing page data unavailable: ' . $e->getMessage());
}

$steps = [
    ['1', 'Search', 'Type what you need or pick an area to compare upfront pricing.'],
    ['2', 'Pick a verified pro', 'Choose an ID-checked specialist based on rating, area, and price.'],
    ['3', 'Book & pay after', 'Pick a date and time, track status live, and pay only once done.'],
];

$faqs = [
    'Do I pay before the job is done?' =>
        'No. You book without paying anything up front. Once the job is marked completed you can settle up via bKash, Nagad, bank transfer or cash.',
    'How are providers verified?' =>
        'Every provider submits their national ID and service area at registration. Our admin team reviews each profile before it appears in search.',
    'Can I cancel or reschedule a booking?' =>
        'Yes. You can cancel any booking that has not started yet directly from My Bookings.',
    'How do I become a provider?' =>
        'Register as a Service Provider, add your national ID and service pricing, and start receiving bookings once approved.',
];

include __DIR__ . '/includes/header.php';
?>

<style>
.lf-hero-clean {
  background: linear-gradient(135deg, #0B1120 0%, #132248 65%, #1E3A8A 100%);
  color: #fff;
  padding: clamp(3rem, 6vw, 4.75rem) 0;
}
.lf-hero-search {
  background: #fff;
  border-radius: 16px;
  padding: 6px;
  box-shadow: 0 20px 44px rgba(2, 6, 23, .32);
}
.lf-step-box {
  background: rgba(255, 255, 255, .08);
  border: 1px solid rgba(255, 255, 255, .14);
  border-radius: 18px;
  padding: 1.5rem;
}
.lf-step-num {
  width: 28px; height: 28px; border-radius: 999px;
  display: inline-grid; place-items: center;
  background: #2563EB; color: #fff; font-size: .82rem; font-weight: 700;
  flex: none;
}
</style>

<!-- ============================================================== Hero -->
<section class="lf-hero-clean">
  <div class="container">
    <div class="row align-items-center g-4 g-lg-5">
      <div class="col-lg-7">
        <span class="trust-pill mb-3">
          <span class="badge rounded-pill bg-success me-1">Live</span> Verified pros across Dhaka
        </span>
        <h1 class="display-5 fw-bold lh-sm mb-3">
          Book a trusted home service pro in 3 simple steps.
        </h1>
        <p class="lead text-white-50 mb-4" style="max-width:40rem">
          Search electricians, plumbers, AC technicians and cleaners with clear upfront pricing.
        </p>

        <form action="<?= e(base_url('services.php')) ?>" method="get" class="lf-hero-search mb-3" role="search">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-sm-8">
              <label class="visually-hidden" for="hero-search">Search for a service</label>
              <input id="hero-search" name="q" type="search"
                     class="form-control form-control-lg border-0 shadow-none text-dark"
                     placeholder="What do you need fixed? e.g. AC servicing, drain, wiring"
                     autocomplete="off">
            </div>
            <div class="col-12 col-sm-4 d-grid">
              <button class="btn btn-primary btn-lg fw-semibold" type="submit">Search</button>
            </div>
          </div>
        </form>

        <div class="d-flex flex-wrap align-items-center gap-2 small">
          <span class="text-white-50">Popular:</span>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=AC')) ?>">AC servicing</a>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=plumber')) ?>">Plumbing</a>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=electrician')) ?>">Electrical</a>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=cleaning')) ?>">Cleaning</a>
        </div>
      </div>

      <div class="col-lg-5">
        <div class="lf-step-box">
          <div class="small text-uppercase fw-bold text-info mb-3" style="letter-spacing:.08em">How booking works</div>
          <div class="d-grid gap-3 mb-4">
            <?php foreach ($steps as [$num, $title, $desc]): ?>
              <div class="d-flex gap-3 align-items-start">
                <span class="lf-step-num"><?= e($num) ?></span>
                <div>
                  <div class="fw-semibold text-white"><?= e($title) ?></div>
                  <div class="small text-white-50"><?= e($desc) ?></div>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <a class="btn btn-light fw-semibold flex-grow-1" href="<?= e(base_url('providers.php')) ?>">Browse verified pros</a>
            <a class="btn btn-outline-light" href="<?= e(base_url('register.php')) ?>">Sign up free</a>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-3 text-center mt-4 pt-4 border-top border-white border-opacity-10">
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold mb-0"><?= number_format($stats['pros']) ?>+</div>
        <div class="small text-white-50">Verified pros</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold mb-0"><?= number_format($stats['services']) ?></div>
        <div class="small text-white-50">Active services</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold mb-0"><?= number_format($stats['jobs']) ?></div>
        <div class="small text-white-50">Jobs completed</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold text-warning mb-0"><?= $stats['rating'] > 0 ? e(number_format($stats['rating'], 1)) . ' ★' : '—' ?></div>
        <div class="small text-white-50">Avg rating</div>
      </div>
    </div>
  </div>
</section>

<!-- ======================================================= 3 Clear Steps -->
<section id="how" class="py-5 bg-white">
  <div class="container">
    <div class="text-center mb-4">
      <h2 class="h3 fw-bold mb-1">From problem to fixed in 3 steps</h2>
      <p class="text-muted-2 mb-0">Simple, transparent booking without hidden charges.</p>
    </div>
    <div class="row g-3">
      <?php foreach ($steps as [$num, $title, $desc]): ?>
        <div class="col-md-4">
          <div class="card p-4 h-100">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="lf-step-num"><?= e($num) ?></span>
              <h3 class="h6 fw-bold mb-0"><?= e($title) ?></h3>
            </div>
            <p class="small text-muted-2 mb-0"><?= e($desc) ?></p>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>

<!-- ======================================================= Categories -->
<?php if ($cats): ?>
<section class="py-5 bg-light">
  <div class="container">
    <div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
      <div>
        <h2 class="h3 fw-bold mb-1">Browse by category</h2>
        <p class="text-muted-2 mb-0">Choose what you need help with.</p>
      </div>
      <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('services.php')) ?>">All services →</a>
    </div>
    <div class="row g-3">
      <?php foreach ($cats as $c): ?>
        <div class="col-6 col-md-3">
          <a class="card card-hover p-3 h-100 text-decoration-none text-dark" href="<?= e(base_url('services.php?category=' . (int)$c['id'])) ?>">
            <div class="fs-3 mb-2" aria-hidden="true"><?= e($c['icon']) ?></div>
            <div class="fw-semibold"><?= e($c['name']) ?></div>
            <div class="small text-muted-2"><?= (int)$c['service_count'] ?> service<?= (int)$c['service_count'] === 1 ? '' : 's' ?></div>
          </a>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ================================================ Featured services -->
<?php if ($featured): ?>
<section class="py-5 bg-white">
  <div class="container">
    <div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
      <div>
        <h2 class="h3 fw-bold mb-1">Popular services</h2>
        <p class="text-muted-2 mb-0">Clear starting prices from verified pros.</p>
      </div>
      <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('services.php')) ?>">See all →</a>
    </div>
    <div class="row g-3">
      <?php foreach ($featured as $s): ?>
        <div class="col-sm-6 col-lg-3">
          <div class="card card-hover p-4 h-100 d-flex flex-column">
            <h3 class="h6 fw-semibold mb-1"><?= e($s['name']) ?></h3>
            <div class="small text-muted-2 mb-3">
              <?= e($s['icon'] . ' ' . $s['category_name']) ?> · <?= (int)$s['pro_count'] ?> pro<?= (int)$s['pro_count'] === 1 ? '' : 's' ?>
            </div>
            <div class="mt-auto d-flex justify-content-between align-items-center gap-2 pt-3 border-top">
              <div class="fw-bold text-brand">From <?= e(money($s['from_price'] ?? $s['base_price'])) ?></div>
              <a class="btn btn-sm btn-primary" href="<?= e(base_url('providers.php?service=' . (int)$s['id'])) ?>">Book now</a>
            </div>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ================================================== Top providers -->
<?php if ($topProviders): ?>
<section class="py-5 bg-light">
  <div class="container">
    <div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
      <div>
        <h2 class="h3 fw-bold mb-1">Top verified pros</h2>
        <p class="text-muted-2 mb-0">ID-checked professionals rated by real customers.</p>
      </div>
      <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('providers.php')) ?>">All pros →</a>
    </div>
    <div class="row g-3">
      <?php foreach ($topProviders as $p): ?>
        <?php $areaLabel = $p['service_area'] ?: ($p['city'] ?: 'Dhaka'); ?>
        <div class="col-md-4">
          <div class="card card-hover p-4 h-100 d-flex flex-column">
            <div class="d-flex gap-3 align-items-center mb-3">
              <?= avatar($p['name'], 'lg') ?>
              <div class="min-w-0">
                <h3 class="h6 fw-semibold mb-1 text-truncate"><?= e($p['name']) ?></h3>
                <div class="small text-muted-2">
                  📍 <?= e($areaLabel) ?> · <?= (int)$p['review_count'] > 0 ? '★ ' . e(number_format((float)$p['rating'], 1)) : 'New pro' ?>
                </div>
              </div>
            </div>
            <div class="mt-auto d-flex justify-content-between align-items-center gap-2 pt-3 border-top">
              <div class="fw-bold text-brand">
                <?= $p['min_price'] !== null ? 'From ' . e(money_short($p['min_price'])) : 'Verified pro' ?>
              </div>
              <a class="btn btn-sm btn-primary" href="<?= e(base_url('provider.php?id=' . (int)$p['id'])) ?>">View profile</a>
            </div>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ========================================================== FAQ -->
<section id="faq" class="py-5 bg-white">
  <div class="container">
    <div class="row g-4 align-items-start">
      <div class="col-lg-4">
        <h2 class="h3 fw-bold mb-2">Quick answers</h2>
        <p class="text-muted-2 mb-3">Need something else? <a href="<?= e(base_url('contact.php')) ?>">Contact support</a>.</p>
        <a class="btn btn-outline-primary btn-sm" href="<?= e(base_url('register.php?role=provider')) ?>">Join as a pro</a>
      </div>
      <div class="col-lg-8">
        <div class="accordion" id="lfFaq">
          <?php $i = 0; foreach ($faqs as $q => $a): $i++; ?>
            <div class="accordion-item border rounded-3 mb-2 overflow-hidden">
              <h3 class="accordion-header">
                <button class="accordion-button fw-semibold shadow-none<?= $i > 1 ? ' collapsed' : '' ?>" type="button"
                        data-bs-toggle="collapse" data-bs-target="#faq<?= $i ?>"
                        aria-expanded="<?= $i === 1 ? 'true' : 'false' ?>" aria-controls="faq<?= $i ?>">
                  <?= e($q) ?>
                </button>
              </h3>
              <div id="faq<?= $i ?>" class="accordion-collapse collapse<?= $i === 1 ? ' show' : '' ?>" data-bs-parent="#lfFaq">
                <div class="accordion-body small text-muted-2"><?= e($a) ?></div>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ==================================================== Closing CTA -->
<section id="about" class="py-4 bg-light border-top">
  <div class="container d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
    <div>
      <div class="fw-bold">Ready to book a pro or offer your services?</div>
      <div class="small text-muted-2">Create a free account in under a minute.</div>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>">Browse services</a>
      <a class="btn btn-outline-secondary" href="<?= e(base_url('register.php')) ?>">Create account</a>
    </div>
  </div>
</section>

<?php include __DIR__ . '/includes/footer.php'; ?>
