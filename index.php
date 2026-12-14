<?php
/**
 * LocalFix landing page (public, signed-out view).
 * Signed-in visitors go straight to their dashboard.
 */
require __DIR__ . '/config/database.php';
require_once __DIR__ . '/config/location.php';

if (current_user()) {
    redirect(dashboard_url_for());
}

$page_title           = 'Book a Verified Local Pro in Dhaka';
$meta_description     = 'Book verified electricians, plumbers, AC technicians and cleaners in Dhaka with LocalFix. Find nearby online pros on the live map and pay only after the job is done.';
$main_class           = 'lf-landing';
$include_location_map = true;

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
    ['1', 'Search', 'Type what you need or tap Use My Location to see nearby pros.'],
    ['2', 'Pick a verified pro', 'Choose an ID-checked specialist based on rating, area, and price.'],
    ['3', 'Book & pay after', 'Pick a date and time, track status live, and pay only once done.'],
];

$dhakaAreas = [
    ['Dhanmondi', 23.7461, 90.3742],
    ['Gulshan',   23.7925, 90.4078],
    ['Banani',    23.7937, 90.4066],
    ['Uttara',    23.8759, 90.3795],
    ['Mirpur',    23.8223, 90.3654],
    ['Motijheel', 23.7330, 90.4172],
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
  padding: clamp(2.75rem, 5vw, 4.25rem) 0;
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
  padding: 1.4rem;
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
          <span class="badge rounded-pill bg-success me-1" data-i18n="Live"><?= e(lf_t('Live')) ?></span>
          <span data-i18n="Verified pros across Dhaka"><?= e(lf_t('Verified pros across Dhaka')) ?></span>
        </span>
        <h1 class="display-5 fw-bold lh-sm mb-3" data-i18n="Book a trusted home service pro in 3 simple steps.">
          <?= e(lf_t('Book a trusted home service pro in 3 simple steps.')) ?>
        </h1>
        <p class="lead text-white-50 mb-4" style="max-width:40rem" data-i18n="Search electricians, plumbers, AC technicians and cleaners with clear upfront pricing.">
          <?= e(lf_t('Search electricians, plumbers, AC technicians and cleaners with clear upfront pricing.')) ?>
        </p>

        <form action="<?= e(base_url('services.php')) ?>" method="get" class="lf-hero-search mb-3" role="search">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-sm-8">
              <label class="visually-hidden" for="hero-search">Search for a service</label>
              <input id="hero-search" name="q" type="search"
                     class="form-control form-control-lg border-0 shadow-none text-dark"
                     placeholder="<?= e(lf_t('What do you need fixed? e.g. AC servicing, drain, wiring')) ?>"
                     data-i18n-placeholder="What do you need fixed? e.g. AC servicing, drain, wiring"
                     autocomplete="off">
            </div>
            <div class="col-12 col-sm-4 d-grid">
              <button class="btn btn-primary btn-lg fw-semibold" type="submit" data-i18n="Search"><?= e(lf_t('Search')) ?></button>
            </div>
          </div>
        </form>

        <div class="d-flex flex-wrap align-items-center gap-2 small">
          <span class="text-white-50" data-i18n="Popular:"><?= e(lf_t('Popular:')) ?></span>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=AC')) ?>">AC servicing</a>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=plumber')) ?>">Plumbing</a>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=electrician')) ?>">Electrical</a>
          <a class="badge bg-white bg-opacity-10 text-white text-decoration-none px-3 py-2 rounded-pill" href="<?= e(base_url('services.php?q=cleaning')) ?>">Cleaning</a>
        </div>
      </div>

      <div class="col-lg-5">
        <div class="lf-step-box">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <div class="small text-uppercase fw-bold text-info" style="letter-spacing:.08em" data-i18n="How it works"><?= e(lf_t('How it works')) ?></div>
            <svg class="lf-float-svg" width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
              <circle cx="20" cy="20" r="19" stroke="rgba(16,185,129,0.45)" stroke-width="1.5"/>
              <path d="M20 9C15.6 9 12 12.6 12 17c0 5.6 8 14 8 14s8-8.4 8-14c0-4.4-3.6-8-8-8z" fill="#2563EB" stroke="#93C5FD" stroke-width="1.5"/>
              <circle cx="20" cy="17" r="3" fill="#10B981"/>
            </svg>
          </div>
          <div class="d-grid gap-3 mb-4">
            <?php foreach ($steps as [$num, $title, $desc]): ?>
              <div class="d-flex gap-3 align-items-start">
                <span class="lf-step-num"><?= e($num) ?></span>
                <div>
                  <div class="fw-semibold text-white" data-i18n="<?= e($title) ?>"><?= e(lf_t($title)) ?></div>
                  <div class="small text-white-50"><?= e($desc) ?></div>
                </div>
              </div>
            <?php endforeach; ?>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <a class="btn btn-light fw-semibold flex-grow-1" href="#live-map-finder" data-i18n="Find nearby providers on the map"><?= e(lf_t('Find nearby providers on the map')) ?></a>
            <a class="btn btn-outline-light" href="<?= e(base_url('register.php')) ?>" data-i18n="Sign up free"><?= e(lf_t('Sign up free')) ?></a>
          </div>
        </div>
      </div>
    </div>

    <div class="row g-3 text-center mt-4 pt-4 border-top border-white border-opacity-10">
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold mb-0"><?= number_format($stats['pros']) ?>+</div>
        <div class="small text-white-50" data-i18n="Verified pros"><?= e(lf_t('Verified pros')) ?></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold mb-0"><?= number_format($stats['services']) ?></div>
        <div class="small text-white-50" data-i18n="Active services"><?= e(lf_t('Active services')) ?></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold mb-0"><?= number_format($stats['jobs']) ?></div>
        <div class="small text-white-50" data-i18n="Jobs completed"><?= e(lf_t('Jobs completed')) ?></div>
      </div>
      <div class="col-6 col-md-3">
        <div class="h3 fw-bold text-warning mb-0"><?= $stats['rating'] > 0 ? e(number_format($stats['rating'], 1)) . ' ★' : '—' ?></div>
        <div class="small text-white-50" data-i18n="Avg rating"><?= e(lf_t('Avg rating')) ?></div>
      </div>
    </div>
  </div>
</section>

<!-- ================================================ Pathao Live Map Finder -->
<section id="live-map-finder" class="py-5 bg-white">
  <div class="container">
    <div class="card p-3 p-md-4" data-live-finder
         data-endpoint="<?= e(base_url('nearby_providers.php')) ?>"
         data-tile-url="<?= e(location_tile_url()) ?>"
         data-initial-lat="23.8103"
         data-initial-lng="90.4125"
         data-autoload="true">
      <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h2 class="h4 fw-bold mb-1" data-i18n="Find nearby providers on the map"><?= e(lf_t('Find nearby providers on the map')) ?></h2>
          <div class="small text-muted-2" data-live-status>Loading nearby verified pros...</div>
        </div>
        <button type="button" class="btn btn-primary btn-touch px-3" data-live-locate>
          📍 <span data-i18n="Use My Location"><?= e(lf_t('Use My Location')) ?></span>
        </button>
      </div>

      <div class="d-flex flex-wrap gap-2 align-items-center mb-3">
        <?php foreach ($dhakaAreas as [$aName, $aLat, $aLng]): ?>
          <button type="button" class="badge-filter" data-quick-area data-lat="<?= e((string)$aLat) ?>" data-lng="<?= e((string)$aLng) ?>"><?= e($aName) ?></button>
        <?php endforeach; ?>
        <select class="form-select form-select-sm ms-auto" style="max-width:170px" data-live-radius aria-label="Search radius">
          <option value="5">Within 5 km</option>
          <option value="15" selected>Within 15 km</option>
          <option value="30">Within 30 km</option>
        </select>
      </div>

      <div class="row g-3">
        <div class="col-lg-7">
          <div class="location-map"><div data-live-map-canvas></div></div>
        </div>
        <div class="col-lg-5">
          <div class="d-grid gap-2" data-live-results style="max-height:360px;overflow-y:auto"></div>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ======================================================= 3 Clear Steps -->
<section id="how" class="py-5 bg-light">
  <div class="container">
    <div class="text-center mb-4">
      <h2 class="h3 fw-bold mb-1" data-i18n="From problem to fixed in 3 steps"><?= e(lf_t('From problem to fixed in 3 steps')) ?></h2>
      <p class="text-muted-2 mb-0" data-i18n="Simple, transparent booking without hidden charges."><?= e(lf_t('Simple, transparent booking without hidden charges.')) ?></p>
    </div>
    <div class="row g-3">
      <?php foreach ($steps as [$num, $title, $desc]): ?>
        <div class="col-md-4">
          <div class="card p-4 h-100">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span class="lf-step-num"><?= e($num) ?></span>
              <h3 class="h6 fw-bold mb-0" data-i18n="<?= e($title) ?>"><?= e(lf_t($title)) ?></h3>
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
<section class="py-5 bg-white">
  <div class="container">
    <div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
      <div>
        <h2 class="h3 fw-bold mb-1" data-i18n="Browse by category"><?= e(lf_t('Browse by category')) ?></h2>
      </div>
      <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('services.php')) ?>" data-i18n="All services →"><?= e(lf_t('All services →')) ?></a>
    </div>
    <div class="row g-2 g-md-3">
      <?php foreach ($cats as $c):
        $catTheme = lf_category_theme((string)$c['name'], (string)$c['icon']);
      ?>
        <div class="col-6 col-md-3">
          <a class="card lf-cat-tile p-3 h-100 text-decoration-none"
             style="--cat-bg:<?= e($catTheme['bg']) ?>;--cat-fg:<?= e($catTheme['fg']) ?>;--cat-border:<?= e($catTheme['border']) ?>"
             href="<?= e(base_url('services.php?category=' . (int)$c['id'])) ?>">
            <div class="fs-2 mb-2" aria-hidden="true"><?= e($c['icon']) ?></div>
            <div class="fw-bold"><?= e($c['name']) ?></div>
            <div class="small opacity-75"><?= (int)$c['service_count'] ?> service<?= (int)$c['service_count'] === 1 ? '' : 's' ?></div>
          </a>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ================================================ Featured services -->
<?php if ($featured): ?>
<section class="py-5 bg-light">
  <div class="container">
    <div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
      <div>
        <h2 class="h3 fw-bold mb-1" data-i18n="Popular services"><?= e(lf_t('Popular services')) ?></h2>
      </div>
      <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('services.php')) ?>" data-i18n="See all →"><?= e(lf_t('See all →')) ?></a>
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
              <a class="btn btn-sm btn-primary" href="<?= e(base_url('providers.php?service=' . (int)$s['id'])) ?>" data-i18n="Book now"><?= e(lf_t('Book now')) ?></a>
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
<section class="py-5 bg-white">
  <div class="container">
    <div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-4">
      <div>
        <h2 class="h3 fw-bold mb-1" data-i18n="Top verified pros"><?= e(lf_t('Top verified pros')) ?></h2>
      </div>
      <a class="btn btn-sm btn-outline-primary" href="<?= e(base_url('providers.php')) ?>" data-i18n="All pros →"><?= e(lf_t('All pros →')) ?></a>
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
              <a class="btn btn-sm btn-primary" href="<?= e(base_url('provider.php?id=' . (int)$p['id'])) ?>" data-i18n="View profile"><?= e(lf_t('View profile')) ?></a>
            </div>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ========================================================== FAQ -->
<section id="faq" class="py-5 bg-light">
  <div class="container">
    <div class="row g-4 align-items-start">
      <div class="col-lg-4">
        <h2 class="h3 fw-bold mb-2" data-i18n="Quick answers"><?= e(lf_t('Quick answers')) ?></h2>
        <p class="text-muted-2 mb-3">Need help? <a href="<?= e(base_url('contact.php')) ?>">Contact support</a>.</p>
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
<section id="about" class="py-4 bg-white border-top">
  <div class="container d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
    <div>
      <div class="fw-bold" data-i18n="Ready to book a pro or offer your services?"><?= e(lf_t('Ready to book a pro or offer your services?')) ?></div>
    </div>
    <div class="d-flex flex-wrap gap-2">
      <a class="btn btn-primary" href="<?= e(base_url('services.php')) ?>" data-i18n="Browse services"><?= e(lf_t('Browse services')) ?></a>
      <a class="btn btn-outline-secondary" href="<?= e(base_url('register.php')) ?>" data-i18n="Create account"><?= e(lf_t('Create account')) ?></a>
    </div>
  </div>
</section>

<?php include __DIR__ . '/includes/footer.php'; ?>
