<?php if (empty($hide_footer)): ?>
</main>

<footer class="footer-lf pt-5">
  <div class="container">
    <div class="row g-4 pb-4">
      <div class="col-lg-4">
        <div class="footer-brand d-flex align-items-center gap-2 mb-2">
          <span class="brand-mark">🔧</span> LocalFix
        </div>
        <p class="mb-3" style="max-width:38ch">
          Connecting households with verified local technicians since 2025.
          Upfront pricing, background-checked pros and support at every step.
        </p>
        <div class="d-flex gap-2 flex-wrap">
          <span class="trust-pill" style="background:rgba(255,255,255,.08)">🔒 Secure payments</span>
          <span class="trust-pill" style="background:rgba(255,255,255,.08)">✅ Verified pros</span>
        </div>
      </div>
      <div class="col-6 col-lg-2">
        <h6>For customers</h6>
        <ul class="list-unstyled d-grid gap-2 mb-0">
          <li><a href="<?= e(base_url('services.php')) ?>">Browse services</a></li>
          <li><a href="<?= e(base_url('providers.php')) ?>">Find a pro</a></li>
          <li><a href="<?= e(base_url('register.php')) ?>">Create account</a></li>
          <li><a href="<?= e(base_url('complaint.php')) ?>">Raise a complaint</a></li>
        </ul>
      </div>
      <div class="col-6 col-lg-2">
        <h6>For providers</h6>
        <ul class="list-unstyled d-grid gap-2 mb-0">
          <li><a href="<?= e(base_url('register.php?role=provider')) ?>">Join as a pro</a></li>
          <li><a href="<?= e(base_url('provider/index.php')) ?>">Provider dashboard</a></li>
          <li><a href="<?= e(base_url('provider/services.php')) ?>">Set your prices</a></li>
          <li><a href="<?= e(base_url('index.php#how')) ?>">How it works</a></li>
        </ul>
      </div>
      <div class="col-6 col-lg-2">
        <h6>Company</h6>
        <ul class="list-unstyled d-grid gap-2 mb-0">
          <li><a href="<?= e(base_url('index.php#about')) ?>">About us</a></li>
          <li><a href="<?= e(base_url('index.php#how')) ?>">How it works</a></li>
          <li><a href="<?= e(base_url('index.php#faq')) ?>">FAQ</a></li>
          <li><a href="<?= e(base_url('contact.php')) ?>">Contact</a></li>
        </ul>
      </div>
      <div class="col-6 col-lg-2">
        <h6>Support</h6>
        <ul class="list-unstyled d-grid gap-2 mb-0">
          <li><a href="<?= e(base_url('complaint.php')) ?>">Complaints</a></li>
          <li><a href="<?= e(base_url('notifications.php')) ?>">Notifications</a></li>
          <li><a href="<?= e(base_url('login.php')) ?>">Sign in</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom d-flex flex-wrap justify-content-between gap-2 py-3">
      <span>&copy; <?= date('Y') ?> LocalFix. Verified local home services.</span>
      <span>Dhaka, Bangladesh</span>
    </div>
  </div>
</footer>
<?php endif; ?>

<?php
$lf_role_nav = $lf_role ?? (function_exists('user_role') ? user_role() : null);
$lf_script_here = rtrim(str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? 'index.php')), '/');
$lf_bnav_active = static function (string $target) use ($lf_script_here): bool {
    $path = rtrim(str_replace('\\', '/', (string)(parse_url(base_url($target), PHP_URL_PATH) ?: '')), '/');
    return $path !== '' && ($path === $lf_script_here || str_ends_with($lf_script_here, '/' . ltrim($target, '/')));
};
if ($lf_role_nav === 'provider') {
    $lf_bottom_items = [
        ['Home',        'bi-house-door-fill',     'provider/index.php'],
        ['Jobs',        'bi-briefcase-fill',      'provider/bookings.php'],
        ['My Services', 'bi-tools',               'provider/services.php'],
        ['Profile',     'bi-person-circle',       'profile.php'],
    ];
} elseif ($lf_role_nav === 'customer') {
    $lf_bottom_items = [
        ['Home',     'bi-house-door-fill',   'customer/index.php'],
        ['Find Pro', 'bi-geo-alt-fill',      'providers.php'],
        ['Bookings', 'bi-calendar2-check',   'customer/bookings.php'],
        ['Profile',  'bi-person-circle',     'profile.php'],
    ];
} elseif ($lf_role_nav === 'admin') {
    $lf_bottom_items = [
        ['Overview',  'bi-speedometer2',      'admin/index.php'],
        ['Bookings',  'bi-calendar2-check',   'admin/bookings.php'],
        ['Providers', 'bi-people-fill',       'admin/providers.php'],
        ['More',      'bi-grid-fill',         '#lfAdminMoreSheet'],
    ];
} else {
    $lf_bottom_items = [
        ['Home',     'bi-house-door-fill',   'index.php'],
        ['Services', 'bi-grid-fill',         'services.php'],
        ['Find Pro', 'bi-geo-alt-fill',      'providers.php'],
        ['Sign in',  'bi-box-arrow-in-right','login.php'],
    ];
}
?>
<nav class="lf-bottom-nav d-md-none" aria-label="Mobile navigation">
  <?php foreach ($lf_bottom_items as [$lbl, $ic, $dest]): ?>
    <?php if (str_starts_with($dest, '#')): ?>
      <button type="button" class="lf-bottom-nav-item" data-bs-toggle="offcanvas" data-bs-target="<?= e($dest) ?>">
        <i class="bi <?= e($ic) ?>" aria-hidden="true"></i>
        <span data-i18n="<?= e($lbl) ?>"><?= e(lf_t($lbl)) ?></span>
      </button>
    <?php else: ?>
      <?php $isActive = $lf_bnav_active($dest); ?>
      <a class="lf-bottom-nav-item<?= $isActive ? ' is-active' : '' ?>"
         href="<?= e(base_url($dest)) ?>"
         <?= $isActive ? 'aria-current="page"' : '' ?>>
        <i class="bi <?= e($ic) ?>" aria-hidden="true"></i>
        <span data-i18n="<?= e($lbl) ?>"><?= e(lf_t($lbl)) ?></span>
      </a>
    <?php endif; ?>
  <?php endforeach; ?>
</nav>

<?php if ($lf_role_nav === 'admin'): ?>
<div class="offcanvas offcanvas-bottom rounded-top-4" tabindex="-1" id="lfAdminMoreSheet" aria-labelledby="lfAdminMoreLabel" style="height:auto;max-height:75vh">
  <div class="offcanvas-header border-bottom">
    <h5 class="offcanvas-title fw-bold" id="lfAdminMoreLabel" data-i18n="Manage"><?= e(lf_t('Manage')) ?></h5>
    <button type="button" class="btn-close" data-bs-dismiss="offcanvas" aria-label="Close"></button>
  </div>
  <div class="offcanvas-body pb-4">
    <div class="row g-2">
      <?php foreach ([
          ['admin/complaints.php', '📣 Complaints'],
          ['admin/payments.php',   '💳 Payments'],
          ['admin/services.php',   '🛠️ Services'],
          ['admin/categories.php', '📂 Categories'],
          ['admin/users.php',      '👥 Users'],
          ['admin/reviews.php',    '⭐ Reviews'],
          ['profile.php',          '👤 My profile'],
      ] as [$href, $txt]): ?>
        <div class="col-6">
          <a class="btn btn-outline-secondary w-100 text-start" href="<?= e(base_url($href)) ?>"><?= e($txt) ?></a>
        </div>
      <?php endforeach; ?>
    </div>
  </div>
</div>
<?php endif; ?>

<script id="lf-i18n-data" type="application/json"><?= json_encode(lf_dictionary(), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?></script>
<script defer src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js"></script>
<?php if (!empty($include_location_map)): ?>
<script defer src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<?php endif; ?>
<script defer src="<?= e(asset('js/app.js') . '?v=20261214') ?>"></script>
</body>
</html>
