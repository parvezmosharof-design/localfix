<?php
/**
 * LocalFix landing page (public, signed-out view).
 * Signed-in visitors are sent straight to their dashboard.
 *
 * Every figure on this page is read from the live database, so the marketing
 * copy stays honest after a fresh import of database/localfix.sql.
 */
require __DIR__ . '/config/database.php';

if (current_user()) {
    redirect(dashboard_url_for());
}

$page_title       = 'Book a Verified Local Pro in Dhaka';
$meta_description = 'Book verified electricians, plumbers, AC technicians and cleaners in Dhaka with LocalFix. See the exact price up front, read real reviews, and pay only once the job is done.';
$main_class       = 'lf-landing';

$stats = [
    'pros'     => 0,
    'services' => 0,
    'jobs'     => 0,
    'rating'   => 0.0,
    'reviews'  => 0,
];
$cats         = [];
$featured     = [];
$topProviders = [];
$reviews      = [];

// The landing page must never hard-fail: if a table is missing or empty the
// sections below simply collapse to their empty state.
try {
    $stats['pros'] = (int)$pdo->query(
        "SELECT COUNT(*)
           FROM provider_profiles pp
           JOIN users u ON u.id = pp.user_id
          WHERE pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'"
    )->fetchColumn();

    $stats['services'] = (int)$pdo->query("SELECT COUNT(*) FROM services WHERE status = 'active'")->fetchColumn();
    $stats['jobs']     = (int)$pdo->query("SELECT COUNT(*) FROM bookings WHERE status = 'completed'")->fetchColumn();

    $row = $pdo->query("SELECT AVG(rating) AS avg_rating, COUNT(*) AS n FROM reviews")->fetch();
    if ($row) {
        $stats['rating']  = round((float)$row['avg_rating'], 1);
        $stats['reviews'] = (int)$row['n'];
    }

    $cats = $pdo->query(
        "SELECT c.id, c.name, c.icon, c.description, COUNT(s.id) AS service_count
           FROM service_categories c
           LEFT JOIN services s ON s.category_id = c.id AND s.status = 'active'
          GROUP BY c.id, c.name, c.icon, c.description, c.sort_order
          ORDER BY c.sort_order, c.name"
    )->fetchAll();

    // Cheapest verified-pro offer per service. provider_services.provider_id
    // points at provider_profiles.id, so that is the column to verify.
    $featured = $pdo->query(
        "SELECT s.id, s.name, s.description, s.base_price, s.duration_minutes,
                c.name AS category_name, c.icon,
                MIN(ps.price) AS from_price, COUNT(DISTINCT ps.provider_id) AS pro_count
           FROM services s
           JOIN service_categories c ON c.id = s.category_id
           JOIN provider_services ps ON ps.service_id = s.id
           JOIN provider_profiles pp ON pp.id = ps.provider_id
           JOIN users pu ON pu.id = pp.user_id
          WHERE s.status = 'active'
            AND pp.verification_status = 'verified'
            AND pu.status = 'active' AND pu.role = 'provider'
          GROUP BY s.id, s.name, s.description, s.base_price, s.duration_minutes, c.name, c.icon
          ORDER BY from_price, s.name
          LIMIT 8"
    )->fetchAll();

    $topProviders = $pdo->query(
        "SELECT pp.id, u.name, pp.bio, pp.experience_years, pp.service_area,
                COALESCE(AVG(r.rating), 0) AS rating, COUNT(r.id) AS review_count
           FROM provider_profiles pp
           JOIN users u ON u.id = pp.user_id
           LEFT JOIN reviews r ON r.provider_id = pp.id
          WHERE pp.verification_status = 'verified' AND u.status = 'active' AND u.role = 'provider'
          GROUP BY pp.id, u.name, pp.bio, pp.experience_years, pp.service_area, pp.verified_at
          ORDER BY rating DESC, review_count DESC, pp.verified_at
          LIMIT 6"
    )->fetchAll();

    $reviews = $pdo->query(
        "SELECT r.rating, r.comment, r.created_at, u.name AS customer_name, s.name AS service_name
           FROM reviews r
           JOIN users u ON u.id = r.customer_id
           JOIN bookings b ON b.id = r.booking_id
           JOIN services s ON s.id = b.service_id
          WHERE r.comment IS NOT NULL AND r.comment <> ''
          ORDER BY r.created_at DESC
          LIMIT 6"
    )->fetchAll();
} catch (Throwable $e) {
    error_log('[LocalFix] landing page data unavailable: ' . $e->getMessage());
}

$steps = [
    ['bi-search',        'Search and compare', 'Pick a service or browse verified pros near you. Filter by price, rating and experience.'],
    ['bi-calendar-check','Book a time slot',    'Choose a date and time, add the address and describe the problem. The pro is notified instantly.'],
    ['bi-tools',         'Track the job',       'Your pro accepts, starts and completes the work. You follow every step from your own dashboard.'],
    ['bi-cash-coin',     'Pay and review',      'Settle up by bKash, Nagad, bank transfer or cash, then rate the service.'],
];

$faqs = [
    'Do I pay before the job is done?' =>
        'No. You book without paying anything. Once the provider marks the job complete you can settle the bill by bKash, Nagad, bank transfer or cash. If you paid and something went wrong, your provider can issue a refund from the booking screen.',
    'How are providers verified?' =>
        'Every provider submits their national ID and the area they cover at registration. Our admin team reviews each application by hand, and only then does the profile appear in search results.',
    'Can I cancel or reschedule a booking?' =>
        'You can cancel any booking that has not started yet from your My Bookings page, with a reason so the provider is told. If the pro has already set off, raise a complaint instead and we will review the visit.',
    'What if the provider does not turn up?' =>
        'Raise a complaint against the booking. We contact both parties and, where the provider no-shows, refund anything already paid.',
    'Can I leave more than one review?' =>
        'One review per completed booking, and you can edit it any time from My Bookings. Only customers who actually had the job done can rate a pro, so every score is real.',
    'How do I become a provider?' =>
        'Register with the provider role, fill in your profile and national ID, then wait for admin approval. Once approved you can set your services and prices and start receiving bookings.',
];

include __DIR__ . '/includes/header.php';
?>

<!-- LocalFix premium visual layer: presentation only; PHP data and routes remain unchanged. -->
<style>
:root {
  --lf-ink: #101b2b;
  --lf-ink-soft: #1b2c42;
  --lf-teal: #18c6ad;
  --lf-teal-deep: #0e9d8b;
  --lf-gold: #e8c88a;
  --lf-paper: #f6f8fb;
  --lf-line: rgba(22, 42, 65, .09);
  --lf-shadow: 0 18px 50px rgba(17, 34, 54, .09), 0 3px 10px rgba(17, 34, 54, .04);
  --lf-shadow-hover: 0 28px 70px rgba(17, 34, 54, .16), 0 8px 20px rgba(18, 184, 161, .1);
}
.lf-landing { color: var(--lf-ink); background: #fff; }
.lf-hero {
  isolation: isolate; position: relative; overflow: hidden; color: #fff;
  padding: clamp(4.5rem, 8vw, 7.5rem) 0 clamp(3.5rem, 6vw, 5.5rem);
  background: radial-gradient(ellipse at 78% 20%, rgba(31, 126, 133, .34), transparent 35%),
              radial-gradient(ellipse at 16% 95%, rgba(22, 198, 173, .13), transparent 38%),
              linear-gradient(128deg, #0b1422 0%, #13263a 54%, #102d3b 100%);
}
.lf-hero::before, .lf-hero::after { content:""; position:absolute; z-index:-1; pointer-events:none; }
.lf-hero::before {
  width: min(55vw, 720px); aspect-ratio:1; right:-12%; top:-36%; border-radius:50%;
  border:1px solid rgba(255,255,255,.09); box-shadow:0 0 0 42px rgba(255,255,255,.018),0 0 0 90px rgba(255,255,255,.014);
}
.lf-hero::after { width:42rem; height:42rem; right:8%; bottom:-34rem; border-radius:50%; background:rgba(20,190,172,.2); filter:blur(90px); }
.lf-blob { position:absolute; z-index:-1; border-radius:50%; filter:blur(70px); opacity:.28; pointer-events:none; animation:lf-drift 18s ease-in-out infinite alternate; }
.lf-blob-1 { width:22rem;height:22rem;background:#18bca9;top:-9rem;left:-10rem; }
.lf-blob-2 { width:20rem;height:20rem;background:#5673b5;bottom:-11rem;right:-7rem;animation-delay:-8s; }
@keyframes lf-drift { to { transform:translate3d(18px,-22px,0) scale(1.06); } }
.lf-hero .container { z-index:1!important; }
.lf-hero .trust-pill { color:#e8f5f4!important; border-color:rgba(255,255,255,.15)!important; background:rgba(255,255,255,.075)!important; backdrop-filter:blur(14px); letter-spacing:.025em; }
.lf-pulse { display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:#55e0b7;box-shadow:0 0 0 5px rgba(85,224,183,.13); }
.lf-hero .lf-h1 { max-width:13ch; letter-spacing:-.045em; text-wrap:balance; text-shadow:0 5px 28px rgba(0,0,0,.2); }
.lf-hero .lf-lead { max-width:38rem;color:rgba(239,247,250,.72)!important;line-height:1.75; }
.lf-search-group { padding:6px;background:rgba(255,255,255,.97);border:1px solid rgba(255,255,255,.6);border-radius:17px;box-shadow:0 22px 54px rgba(0,0,0,.26),inset 0 1px 0 #fff; }
.lf-search-group .form-control { min-height:56px;font-size:1rem; }
.btn-glow { border:0;background:linear-gradient(135deg,#20cbb3,#0ca48f);box-shadow:0 10px 28px rgba(12,164,143,.28),inset 0 1px 0 rgba(255,255,255,.24);transition:transform .25s ease,box-shadow .25s ease,filter .25s ease; }
.btn-glow:hover { transform:translateY(-2px);filter:saturate(1.08);box-shadow:0 16px 34px rgba(12,164,143,.38),inset 0 1px 0 rgba(255,255,255,.24); }
.lf-hero .btn-primary { --bs-btn-bg:#13ae9a;--bs-btn-border-color:#13ae9a;--bs-btn-hover-bg:#0f9685;--bs-btn-hover-border-color:#0f9685; }
.lf-hero .btn-light { color:#102234;background:linear-gradient(145deg,#fff,#e8f0f3);border:1px solid rgba(255,255,255,.72);box-shadow:0 10px 26px rgba(0,0,0,.14); }
.lf-hero .btn-outline-light { border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.035);backdrop-filter:blur(8px); }
.lf-hero .lf-chips a { padding:.6rem .9rem!important;background:rgba(255,255,255,.075)!important;border-color:rgba(255,255,255,.13)!important;transition:background .2s ease,transform .2s ease; }
.lf-hero .lf-chips a:hover { background:rgba(255,255,255,.15)!important;transform:translateY(-2px); }
.lf-panel-3d {
  position:relative;overflow:hidden;padding:clamp(1.5rem,3vw,2.15rem);border-radius:26px;
  background:linear-gradient(145deg,rgba(255,255,255,.13),rgba(255,255,255,.055));
  border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);
  box-shadow:0 34px 80px rgba(0,0,0,.34),inset 0 1px 0 rgba(255,255,255,.17);
  transform:perspective(1200px) rotateY(-4deg) rotateX(2deg);transition:transform .5s cubic-bezier(.2,.8,.2,1),box-shadow .5s ease;
}
.lf-panel-3d::before { content:"";position:absolute;inset:0 0 auto;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.65),transparent); }
.lf-panel-3d:hover { transform:perspective(1200px) rotateY(0) rotateX(0) translateY(-5px);box-shadow:0 42px 95px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.2); }
.lf-panel-3d .rounded-circle { width:46px;height:46px;display:grid;place-items:center;flex:none;border:1px solid rgba(255,255,255,.12); }
.lf-panel-3d .lf-panel-head { letter-spacing:.16em; }
.lf-panel-3d .lf-panel-list li { padding:.15rem 0; }
.lf-panel-3d .lf-panel-list li>div { line-height:1.55; }
/* Live database metrics get a compact inset glass panel inside the hero. */
.lf-hero .hero-stats { position:relative;margin-top:3rem!important;padding:1.3rem .5rem;border:1px solid rgba(255,255,255,.11)!important;border-radius:20px;background:linear-gradient(110deg,rgba(255,255,255,.09),rgba(255,255,255,.035));box-shadow:0 16px 40px rgba(0,0,0,.13),inset 0 1px 0 rgba(255,255,255,.08); }
.lf-hero .hero-stats .display-6 { letter-spacing:-.035em; }
.lf-landing section.bg-light { background:linear-gradient(180deg,#f7f9fb,#f2f6f8)!important; }
.lf-landing section.py-5 { position:relative; }
.lf-landing h2 { letter-spacing:-.035em; }
.lf-cat-3d,.card-3d,.lf-step-3d {
  position:relative;overflow:hidden;border:1px solid var(--lf-line);border-radius:20px;background:linear-gradient(150deg,#fff 0%,#fbfcfd 100%);
  box-shadow:var(--lf-shadow);transition:transform .32s cubic-bezier(.2,.75,.25,1),box-shadow .32s ease,border-color .32s ease;
  transform-style:preserve-3d;
}
.lf-cat-3d::before,.card-3d::before,.lf-step-3d::before { content:"";position:absolute;inset:0 0 auto;height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,.95),transparent);pointer-events:none; }
.lf-cat-3d:hover,.card-3d:hover,.lf-step-3d:hover { transform:translateY(-7px) perspective(900px) rotateX(1deg);box-shadow:var(--lf-shadow-hover);border-color:rgba(18,184,161,.24); }
.lf-cat-3d { display:block;padding:1.45rem;text-decoration:none;color:inherit; }
.lf-cat-3d:hover { color:inherit; }
.lf-cat-3d .lf-cat-icon { display:inline-grid;place-items:center;width:58px;height:58px;border-radius:17px;color:#087f76;font-size:1.85rem;background:linear-gradient(145deg,#e3faf5,#f1fbf9);box-shadow:inset 0 1px 0 #fff,0 8px 18px rgba(24,198,173,.1);transition:transform .3s ease; }
.lf-cat-3d:hover .lf-cat-icon { transform:translateY(-3px) rotate(-4deg); }
.lf-step-3d { min-height:220px;padding:2rem 1.5rem 1.5rem; }
.lf-step-3d .bi { display:inline-grid;place-items:center;width:54px;height:54px;border-radius:16px;color:#087f76;background:linear-gradient(145deg,#e3faf5,#f4fbfa);box-shadow:inset 0 1px 0 #fff,0 8px 18px rgba(24,198,173,.1); }
.lf-step-num-3d { position:absolute;top:1rem;right:1.1rem;width:35px;height:35px;display:grid;place-items:center;border-radius:12px;color:#087f76;background:linear-gradient(145deg,#e3faf5,#fff);font-size:.82rem;font-weight:800;box-shadow:0 6px 14px rgba(24,198,173,.14); }
.card-3d { border-radius:20px; }
.card-3d .btn-outline-primary,.lf-landing .btn-outline-primary { --bs-btn-color:#087f76;--bs-btn-border-color:rgba(8,127,118,.28);--bs-btn-hover-bg:#087f76;--bs-btn-hover-border-color:#087f76; }
.lf-landing .badge.bg-primary.bg-opacity-10 { color:#087f76!important;background:#e4f7f3!important; }
.lf-landing .text-primary { color:#0d9d8b!important; }
.lf-landing .accordion-button:not(.collapsed) { color:#087f76;background:#f0faf8; }
.lf-landing .accordion-button:focus { box-shadow:0 0 0 .2rem rgba(24,198,173,.16); }
.lf-landing .accordion-item { border-radius:16px!important; }
.lf-landing #about .card { box-shadow:0 24px 60px rgba(17,34,54,.16)!important; }
.lf-landing #about .bg-primary { background:radial-gradient(ellipse at 90% 0%,rgba(74,232,207,.42),transparent 42%),linear-gradient(135deg,#087f76,#0b645f)!important; }
.lf-landing #about .bg-dark { background:radial-gradient(ellipse at 100% 100%,rgba(77,112,167,.3),transparent 45%),linear-gradient(135deg,#111d2c,#1c2c40)!important; }
.lf-landing :focus-visible { outline:3px solid rgba(24,198,173,.75);outline-offset:3px; }
@media (max-width: 991.98px) {
  .lf-panel-3d { transform:none; }
  .lf-hero { padding-top:4rem; }
}
@media (max-width: 575.98px) {
  .lf-hero .lf-h1 { font-size:clamp(2.25rem,11vw,3.4rem); }
  .lf-search-group { padding:4px;border-radius:14px; }
  .lf-search-group .form-control { min-height:50px;font-size:.93rem; }
  .lf-hero + section .container { margin-inline:12px;width:auto; }
  .lf-step-3d { min-height:0; }
}
@media (prefers-reduced-motion: reduce) {
  *,*::before,*::after { scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important; }
}
</style>

<!-- ============================================================== Hero -->
<section class="lf-hero">
  <span class="lf-blob lf-blob-1" aria-hidden="true"></span>
  <span class="lf-blob lf-blob-2" aria-hidden="true"></span>

  <div class="container position-relative z-2">
    <div class="row align-items-center g-5">
      <div class="col-lg-7">
        <span class="trust-pill mb-3 d-inline-flex align-items-center px-3 py-1 rounded-pill bg-white bg-opacity-10 backdrop-blur border border-white border-opacity-20 text-white small">
          <span class="lf-pulse" aria-hidden="true"></span> Same-day service across Dhaka
        </span>

        <h1 class="lf-h1 mb-3 display-4 fw-bold lh-sm">
          Book a verified local pro<br class="d-none d-md-block"> in under two minutes.
        </h1>

        <p class="lead lf-lead mb-4 text-white-50 fs-5">
          Verified electricians, plumbers, AC technicians and cleaners. Compare real prices,
          read honest reviews, and pay only after the job is done.
        </p>

        <form action="<?= e(base_url('services.php')) ?>" method="get"
              class="lf-search mb-4" role="search">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-8">
              <label class="visually-hidden" for="hero-search">Search for a service</label>
              <div class="input-group input-group-lg lf-search-group">
                <span class="input-group-text border-0 bg-transparent text-primary" aria-hidden="true">
                  <i class="bi bi-search fs-5"></i>
                </span>
                <input id="hero-search" name="q" type="search"
                       class="form-control border-0 shadow-none text-dark"
                       value="<?= e(query('q')) ?>"
                       placeholder="What needs fixing? e.g. blocked drain, AC servicing"
                       autocomplete="off">
              </div>
            </div>
            <div class="col-12 col-md-4 d-grid">
              <button class="btn btn-primary btn-lg btn-glow rounded-3 fw-semibold py-3" type="submit">Search services</button>
            </div>
          </div>
        </form>

        <div class="lf-chips mb-4 d-flex flex-wrap align-items-center gap-2">
          <span class="lf-chips-label text-white-50 small">Popular:</span>
          <a class="badge bg-white bg-opacity-10 text-white border border-white border-opacity-10 text-decoration-none px-3 py-2 rounded-pill hover-lift" href="<?= e(base_url('services.php?q=AC')) ?>">AC servicing</a>
          <a class="badge bg-white bg-opacity-10 text-white border border-white border-opacity-10 text-decoration-none px-3 py-2 rounded-pill hover-lift" href="<?= e(base_url('services.php?q=plumber')) ?>">Plumbing</a>
          <a class="badge bg-white bg-opacity-10 text-white border border-white border-opacity-10 text-decoration-none px-3 py-2 rounded-pill hover-lift" href="<?= e(base_url('services.php?q=electrician')) ?>">Electrical</a>
          <a class="badge bg-white bg-opacity-10 text-white border border-white border-opacity-10 text-decoration-none px-3 py-2 rounded-pill hover-lift" href="<?= e(base_url('services.php?q=cleaning')) ?>">Cleaning</a>
        </div>

        <div class="d-flex flex-wrap gap-3 pt-2">
          <a class="btn btn-light btn-lg fw-semibold rounded-3 px-4 shadow-sm" href="<?= e(base_url('services.php')) ?>">Browse all services</a>
          <a class="btn btn-outline-light btn-lg fw-semibold rounded-3 px-4" href="<?= e(base_url('providers.php')) ?>">See verified pros</a>
          <a class="btn btn-link text-white text-decoration-none fw-semibold px-2 d-flex align-items-center"
             href="<?= e(base_url('register.php?role=provider')) ?>">Join as a pro <i class="bi bi-arrow-right ms-2"></i></a>
        </div>
      </div>

      <div class="col-lg-5 d-none d-lg-block">
        <div class="lf-panel-3d">
          <div class="lf-panel-head mb-4 border-bottom border-white border-opacity-10 pb-3">
            <span class="text-uppercase tracking-wider text-info small fw-bold">Why book through LocalFix</span>
          </div>
          <ul class="lf-panel-list list-unstyled mb-4 d-flex flex-column gap-3">
            <li class="d-flex gap-3 align-items-start">
              <span class="rounded-circle p-2 bg-primary bg-opacity-20 text-info fs-5"><i class="bi bi-shield-check"></i></span>
              <div>
                <div class="fw-semibold text-white">Identity-checked pros</div>
                <div class="small text-white-50">Every provider is verified by our admin team before going live.</div>
              </div>
            </li>
            <li class="d-flex gap-3 align-items-start">
              <span class="rounded-circle p-2 bg-success bg-opacity-20 text-success fs-5"><i class="bi bi-receipt"></i></span>
              <div>
                <div class="fw-semibold text-white">Upfront pricing</div>
                <div class="small text-white-50">You see the exact price before you book. No surprises afterwards.</div>
              </div>
            </li>
            <li class="d-flex gap-3 align-items-start">
              <span class="rounded-circle p-2 bg-warning bg-opacity-20 text-warning fs-5"><i class="bi bi-chat-quote"></i></span>
              <div>
                <div class="fw-semibold text-white">Real reviews only</div>
                <div class="small text-white-50">Only customers who completed a job can leave a rating.</div>
              </div>
            </li>
            <li class="d-flex gap-3 align-items-start">
              <span class="rounded-circle p-2 bg-danger bg-opacity-20 text-danger fs-5"><i class="bi bi-life-preserver"></i></span>
              <div>
                <div class="fw-semibold text-white">Support that acts</div>
                <div class="small text-white-50">Raise a complaint on any booking and our team steps in.</div>
              </div>
            </li>
          </ul>
          <a class="btn btn-primary w-100 btn-glow fw-semibold py-3 rounded-3" href="<?= e(base_url('register.php')) ?>">
            Create a free account
          </a>
        </div>
      </div>
    </div>

    <div class="hero-stats row g-4 text-center mt-5 pt-3 border-top border-white border-opacity-10">
      <div class="col-6 col-md-3">
        <div class="display-6 fw-bold text-white mb-1"><?= number_format($stats['pros']) ?>+</div>
        <div class="small text-white-50 text-uppercase tracking-wider">Verified pros</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="display-6 fw-bold text-white mb-1"><?= number_format($stats['services']) ?></div>
        <div class="small text-white-50 text-uppercase tracking-wider">Services listed</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="display-6 fw-bold text-white mb-1"><?= number_format($stats['jobs']) ?></div>
        <div class="small text-white-50 text-uppercase tracking-wider">Jobs completed</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="display-6 fw-bold text-warning mb-1 d-flex align-items-center justify-content-center gap-1">
          <?= $stats['rating'] > 0 ? e(number_format($stats['rating'], 1)) . '<i class="bi bi-star-fill fs-5"></i>' : '&mdash;' ?>
        </div>
        <div class="small text-white-50 text-uppercase tracking-wider">Average rating</div>
      </div>
    </div>
  </div>
</section>

<!-- ======================================================= Categories -->
<section class="py-5 bg-light position-relative">
  <div class="container py-4">
    <?php
    $head_eyebrow   = 'What we cover';
    $head_title     = 'Popular services';
    $head_text      = 'Pick a category to see who is available and what it costs.';
    $head_link      = base_url('services.php');
    $head_link_text = 'View all services';
    require __DIR__ . '/includes/section_head.php';
    ?>

    <?php if ($cats): ?>
      <div class="row g-3 g-lg-4 mt-2">
        <?php foreach ($cats as $c): $count = (int)$c['service_count']; ?>
          <div class="col-6 col-md-4 col-lg-3">
            <a class="lf-cat-3d" href="<?= e(base_url('services.php?category=' . $c['id'])) ?>">
              <span class="lf-cat-icon mb-3" aria-hidden="true"><?= e($c['icon']) ?></span>
              <h3 class="h6 fw-bold text-dark mb-1"><?= e($c['name']) ?></h3>
              <p class="small text-muted mb-3 line-clamp-2"><?= e(excerpt($c['description'], 64)) ?></p>
              <span class="d-flex align-items-center justify-content-between small fw-semibold text-primary">
                <?= $count ?> service<?= $count === 1 ? '' : 's' ?>
                <i class="bi bi-arrow-right" aria-hidden="true"></i>
              </span>
            </a>
          </div>
        <?php endforeach; ?>
      </div>
    <?php else: ?>
      <div class="empty-state card card-3d p-5 text-center">
        <div class="empty-icon fs-1 text-muted mb-3"><i class="bi bi-grid"></i></div>
        <h5 class="fw-bold">No categories yet</h5>
        <p class="text-muted">The catalogue is being set up. You can still browse the full service list.</p>
        <a class="btn btn-primary rounded-pill px-4" href="<?= e(base_url('services.php')) ?>">Browse services</a>
      </div>
    <?php endif; ?>
  </div>
</section>

<!-- ==================================================== How it works -->
<section id="how" class="py-5 bg-white">
  <div class="container py-4">
    <div class="text-center max-w-2xl mx-auto mb-5">
      <span class="badge bg-primary bg-opacity-10 text-primary px-3 py-2 rounded-pill fw-bold text-uppercase tracking-wider small">Simple by design</span>
      <h2 class="display-6 fw-bold text-dark mt-2 mb-3">How LocalFix works</h2>
      <p class="text-muted fs-5 mb-0">Four steps from problem to fixed, with the same price you were quoted.</p>
    </div>

    <div class="row g-4">
      <?php foreach ($steps as $i => [$icon, $title, $body]): ?>
        <div class="col-12 col-sm-6 col-lg-3">
          <div class="lf-step-3d h-100">
            <span class="lf-step-num-3d"><?= $i + 1 ?></span>
            <div class="fs-2 text-primary mb-3" aria-hidden="true"><i class="bi <?= e($icon) ?>"></i></div>
            <h3 class="h6 fw-bold text-dark mb-2"><?= e($title) ?></h3>
            <p class="small text-muted mb-0"><?= e($body) ?></p>
          </div>
        </div>
      <?php endforeach; ?>
    </div>

    <p class="text-center small text-muted mt-5 mb-0">
      <i class="bi bi-info-circle me-1 text-primary" aria-hidden="true"></i>
      Bookings open 60 days ahead, double bookings are blocked automatically, and refunds are
      handled from the provider's own screen.
    </p>
  </div>
</section>

<!-- ================================================ Featured services -->
<?php if ($featured): ?>
<section class="py-5 bg-light">
  <div class="container py-4">
    <?php
    $head_eyebrow   = 'Bookable today';
    $head_title     = 'Popular right now';
    $head_text      = 'Real prices from verified pros, cheapest offer first.';
    $head_link      = base_url('providers.php');
    $head_link_text = 'Meet our pros';
    require __DIR__ . '/includes/section_head.php';
    ?>

    <div class="row g-4 mt-1">
      <?php foreach ($featured as $s):
          $from = $s['from_price'] !== null ? (float)$s['from_price'] : (float)$s['base_price'];
          $pros = (int)$s['pro_count'];
      ?>
        <div class="col-12 col-sm-6 col-lg-3">
          <div class="card card-3d h-100 p-3 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex justify-content-between align-items-center mb-3">
                <span class="badge bg-primary bg-opacity-10 text-primary px-2 py-1 rounded-2 small"><?= e($s['icon'] . ' ' . $s['category_name']) ?></span>
                <span class="small text-muted"><i class="bi bi-clock me-1" aria-hidden="true"></i><?= (int)$s['duration_minutes'] ?> min</span>
              </div>
              <h3 class="h6 fw-bold text-dark mb-2"><?= e($s['name']) ?></h3>
              <p class="small text-muted mb-3 line-clamp-2"><?= e(excerpt($s['description'], 78)) ?></p>
            </div>
            <div class="pt-3 border-top border-light d-flex align-items-end justify-content-between">
              <div>
                <div class="small text-muted">From</div>
                <div class="fs-5 fw-bold text-primary"><?= e(money($from)) ?></div>
                <div class="small text-muted"><?= $pros ?> pro<?= $pros === 1 ? '' : 's' ?> available</div>
              </div>
              <a class="btn btn-outline-primary btn-sm rounded-pill px-3 fw-semibold" href="<?= e(base_url('providers.php?service=' . $s['id'])) ?>">Find pros</a>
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
  <div class="container py-4">
    <?php
    $head_eyebrow   = 'Highest rated';
    $head_title     = 'Top rated professionals';
    $head_text      = 'Verified identity, real experience, real customer reviews.';
    $head_link      = base_url('providers.php');
    $head_link_text = 'See all pros';
    require __DIR__ . '/includes/section_head.php';
    ?>

    <div class="row g-4 mt-1">
      <?php foreach ($topProviders as $p): ?>
        <div class="col-12 col-md-6 col-lg-4">
          <div class="card card-3d h-100 p-4">
            <div class="d-flex gap-3 align-items-start">
              <div class="position-relative">
                <?= avatar($p['name'], 'lg') ?>
              </div>
              <div class="min-w-0 flex-grow-1">
                <h3 class="h6 fw-bold text-dark mb-1 d-flex align-items-center gap-1">
                  <span class="text-truncate"><?= e($p['name']) ?></span>
                  <?php if ((int)$p['review_count'] > 0): ?>
                    <i class="bi bi-patch-check-fill text-primary" title="Identity verified"></i>
                  <?php endif; ?>
                </h3>
                <div class="mb-1"><?= rating_summary($p['rating'], (int)$p['review_count']) ?></div>
                <div class="small text-muted">
                  <?= (int)$p['experience_years'] ?> yrs experience
                  <?php if ($p['service_area']): ?>
                    &middot; <i class="bi bi-geo-alt text-primary" aria-hidden="true"></i> <?= e($p['service_area']) ?>
                  <?php endif; ?>
                </div>
              </div>
            </div>

            <?php if ($p['bio']): ?>
              <p class="small text-muted mt-3 mb-0 line-clamp-2"><?= e(excerpt($p['bio'], 120)) ?></p>
            <?php endif; ?>

            <a class="btn btn-outline-primary w-100 btn-sm rounded-3 fw-semibold mt-4"
               href="<?= e(base_url('provider.php?id=' . $p['id'])) ?>">View profile</a>
          </div>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ======================================================= Reviews -->
<?php if ($reviews): ?>
<section class="py-5 bg-light">
  <div class="container py-4">
    <div class="text-center max-w-2xl mx-auto mb-5">
      <span class="badge bg-primary bg-opacity-10 text-primary px-3 py-2 rounded-pill fw-bold text-uppercase tracking-wider small">Verified feedback</span>
      <h2 class="display-6 fw-bold text-dark mt-2 mb-2">What customers say</h2>
      <p class="text-muted fs-5 mb-0">
        <?= number_format($stats['reviews']) ?> review<?= $stats['reviews'] === 1 ? '' : 's' ?>
        from completed jobs &middot; average <?= $stats['rating'] > 0 ? e(number_format($stats['rating'], 1)) . ' out of 5' : 'not rated yet' ?>
      </p>
    </div>

    <div class="row g-4">
      <?php foreach ($reviews as $r): ?>
        <div class="col-12 col-md-6 col-lg-4">
          <figure class="card card-3d h-100 p-4 mb-0 d-flex flex-column justify-content-between position-relative overflow-hidden">
            <i class="bi bi-quote position-absolute top-0 end-0 text-light fs-1 opacity-50 me-3 mt-2" aria-hidden="true"></i>
            <div>
              <div class="mb-2 text-warning"><?= stars((float)$r['rating'], null, 'sm') ?></div>
              <blockquote class="small text-dark mb-4 position-relative z-1">"<?= e(excerpt($r['comment'], 190)) ?>"</blockquote>
            </div>
            <figcaption class="d-flex align-items-center gap-3 pt-3 border-top border-light">
              <?= avatar($r['customer_name'], 'sm') ?>
              <span class="min-w-0">
                <span class="d-block fw-bold small text-dark text-truncate"><?= e($r['customer_name']) ?></span>
                <span class="d-block small text-muted text-truncate"><?= e($r['service_name']) ?> &middot; <?= e(time_ago($r['created_at'])) ?></span>
              </span>
            </figcaption>
          </figure>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</section>
<?php endif; ?>

<!-- ========================================================== FAQ -->
<section id="faq" class="py-5 bg-white">
  <div class="container py-4">
    <div class="row g-5">
      <div class="col-lg-4">
        <div class="sticky-top" style="top: 2rem;">
          <span class="badge bg-primary bg-opacity-10 text-primary px-3 py-2 rounded-pill fw-bold text-uppercase tracking-wider small">Questions</span>
          <h2 class="display-6 fw-bold text-dark mt-2 mb-3">Frequently asked</h2>
          <p class="text-muted mb-4">
            Everything about payment, verification and cancellations.
            Still unsure? <a href="<?= e(base_url('contact.php')) ?>" class="text-primary fw-semibold text-decoration-none">Contact our team</a>.
          </p>
          <a class="btn btn-outline-primary rounded-pill px-4 fw-semibold" href="<?= e(base_url('services.php')) ?>">Browse services</a>
        </div>
      </div>

      <div class="col-lg-8">
        <div class="accordion accordion-flush" id="lfFaq">
          <?php $i = 0; foreach ($faqs as $q => $a): $i++; ?>
            <div class="accordion-item border-0 mb-3 card-3d overflow-hidden">
              <h3 class="accordion-header">
                <button class="accordion-button rounded-3 fw-bold shadow-none py-3<?= $i > 1 ? ' collapsed' : '' ?>" type="button"
                        data-bs-toggle="collapse" data-bs-target="#faq<?= $i ?>"
                        aria-expanded="<?= $i === 1 ? 'true' : 'false' ?>" aria-controls="faq<?= $i ?>">
                  <?= e($q) ?>
                </button>
              </h3>
              <div id="faq<?= $i ?>" class="accordion-collapse collapse<?= $i === 1 ? ' show' : '' ?>"
                   data-bs-parent="#lfFaq">
                <div class="accordion-body text-muted leading-relaxed pb-4"><?= e($a) ?></div>
              </div>
            </div>
          <?php endforeach; ?>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ==================================================== Closing CTAs -->
<section id="about" class="py-5 bg-light">
  <div class="container py-2">
    <div class="row g-4">
      <div class="col-12 col-lg-7">
        <div class="card border-0 rounded-4 p-4 p-md-5 bg-primary text-white position-relative overflow-hidden shadow-lg h-100">
          <span class="lf-blob lf-blob-1" style="top: -50%; left: -50%; opacity: 0.3;" aria-hidden="true"></span>
          <div class="position-relative z-1">
            <span class="badge bg-white bg-opacity-20 text-white px-3 py-2 rounded-pill fw-bold text-uppercase tracking-wider small mb-3">For customers</span>
            <h2 class="display-6 fw-bold mb-3">Ready to get it fixed?</h2>
            <p class="text-white-50 fs-5 mb-4">
              Create a free account, compare verified pros near you and pay only when the work is done.
            </p>
            <div class="d-flex flex-wrap gap-3">
              <a class="btn btn-light btn-lg fw-bold rounded-3 px-4 shadow-sm" href="<?= e(base_url('services.php')) ?>">Browse services</a>
              <a class="btn btn-outline-light btn-lg fw-semibold rounded-3 px-4" href="<?= e(base_url('register.php')) ?>">Create account</a>
            </div>
          </div>
        </div>
      </div>

      <div class="col-12 col-lg-5">
        <div class="card border-0 rounded-4 p-4 p-md-5 bg-dark text-white position-relative overflow-hidden shadow-lg h-100">
          <span class="lf-blob lf-blob-2" style="bottom: -50%; right: -50%; opacity: 0.3;" aria-hidden="true"></span>
          <div class="position-relative z-1">
            <span class="badge bg-warning text-dark px-3 py-2 rounded-pill fw-bold text-uppercase tracking-wider small mb-3">For pros</span>
            <h2 class="display-6 fw-bold mb-3">Earn more from your skills</h2>
            <p class="text-white-50 fs-5 mb-4">
              List your services, set your own rates and get booked by customers across Dhaka.
            </p>
            <a class="btn btn-warning btn-lg btn-glow fw-bold rounded-3 px-4 text-dark" href="<?= e(base_url('register.php?role=provider')) ?>">
              Join as a pro
            </a>
          </div>
        </div>
      </div>
    </div>
  </div>
</section>

<!-- ================================================== Final strip -->
<section class="py-4 bg-white border-top border-light">
  <div class="container">
    <div class="d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
      <div class="d-flex flex-wrap gap-4 fw-medium text-muted">
        <span class="d-flex align-items-center gap-2"><i class="bi bi-shield-check text-success fs-5" aria-hidden="true"></i> Verified pros</span>
        <span class="d-flex align-items-center gap-2"><i class="bi bi-cash-stack text-primary fs-5" aria-hidden="true"></i> bKash, Nagad, bank or cash</span>
        <span class="d-flex align-items-center gap-2"><i class="bi bi-headset text-warning fs-5" aria-hidden="true"></i> Support on every booking</span>
      </div>
      <a class="btn btn-primary fw-bold px-4 py-2 rounded-3 shadow-sm" href="<?= e(base_url('register.php')) ?>">Create free account</a>
    </div>
  </div>
</section>

<?php include __DIR__ . '/includes/footer.php'; ?>
