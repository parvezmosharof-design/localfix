<?php
/**
 * Shared page chrome: <head>, role-aware navigation, flash messages,
 * breadcrumbs and the opening of <main>.
 *
 * Pages may set before including this file:
 *   $page_title   - browser title
 *   $meta_description - <meta name="description"> override
 *   $main_class   - class list for the <main> wrapper (default: container py-4)
 *   $breadcrumbs  - [ ['label' => 'Home', 'url' => 'index.php'], ... ]
 *   $hide_footer  - true to skip the footer
 */
require_once __DIR__ . '/../config/helpers.php';

$lf_user        = current_user();
$lf_role        = $lf_user['role'] ?? null;
$lf_unread      = $lf_user ? unread_notification_count((int)$lf_user['id']) : 0;
$lf_breadcrumbs = $breadcrumbs ?? [];
$lf_here        = rtrim(str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? 'index.php')), '/');
$lf_flashes     = take_flashes();

/**
 * Marks a nav item active when it points at the current page.
 * Compares the full path, not the file name, so admin/index.php and
 * provider/index.php do not all light up at once.
 */
$lf_is_active = static function (array $item) use ($lf_here) {
    $path = rtrim(str_replace('\\', '/', (string)(parse_url($item['url'], PHP_URL_PATH) ?: '')), '/');
    if ($path === '') {
        return false;
    }
    if ($path === $lf_here) {
        return true;
    }
    // Fall back to a suffix match so a sub-folder install still highlights correctly.
    return $path !== '' && $lf_here !== '' && str_ends_with($lf_here, '/' . $path);
};

// Minimal role-aware navigation: brand, 3 core top-level items, and clean user menu.
if ($lf_role === 'admin') {
    $lf_nav = [
        ['label' => 'Overview', 'url' => base_url('admin/index.php')],
        ['label' => 'Bookings', 'url' => base_url('admin/bookings.php')],
        [
            'label'    => 'Manage',
            'url'      => base_url('admin/providers.php'),
            'children' => [
                ['label' => 'Providers',  'url' => base_url('admin/providers.php')],
                ['label' => 'Complaints', 'url' => base_url('admin/complaints.php')],
                ['label' => 'Payments',   'url' => base_url('admin/payments.php')],
                ['label' => 'Services',   'url' => base_url('admin/services.php')],
                ['label' => 'Categories', 'url' => base_url('admin/categories.php')],
                ['label' => 'Users',      'url' => base_url('admin/users.php')],
                ['label' => 'Reviews',    'url' => base_url('admin/reviews.php')],
            ],
        ],
    ];
} elseif ($lf_role === 'provider') {
    $lf_nav = [
        ['label' => 'Dashboard',   'url' => base_url('provider/index.php')],
        ['label' => 'Bookings',    'url' => base_url('provider/bookings.php')],
        ['label' => 'My Services', 'url' => base_url('provider/services.php')],
    ];
} elseif ($lf_role === 'customer') {
    $lf_nav = [
        ['label' => 'Dashboard',   'url' => base_url('customer/index.php')],
        ['label' => 'Services',    'url' => base_url('services.php')],
        ['label' => 'My Bookings', 'url' => base_url('customer/bookings.php')],
    ];
} else {
    $lf_nav = [
        ['label' => 'Services',     'url' => base_url('services.php')],
        ['label' => 'Providers',    'url' => base_url('providers.php')],
        ['label' => 'How it works', 'url' => base_url('index.php#how')],
    ];
}
?>
<!doctype html>
<html lang="<?= e(lf_lang()) ?>" data-theme="<?= e(lf_theme()) ?>">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="<?= e($meta_description ?? 'LocalFix connects you with verified local technicians - electricians, plumbers, AC specialists, cleaners and more. Book a trusted pro in minutes.') ?>">
<meta name="theme-color" content="#0B1120">
<title><?= e(($page_title ?? 'Home') . ' - LocalFix') ?></title>
<script>
(function(){
  try {
    var t = localStorage.getItem('lf_theme');
    if (t === 'dark' || t === 'light') {
      document.documentElement.dataset.theme = t;
      document.cookie = 'lf_theme=' + t + ';path=/;max-age=31536000;SameSite=Lax';
    }
    var l = localStorage.getItem('lf_lang');
    if (l === 'bn' || l === 'en') {
      document.documentElement.lang = l;
      document.cookie = 'lf_lang=' + l + ';path=/;max-age=31536000;SameSite=Lax';
    }
  } catch (e) {}
})();
</script>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🔧</text></svg>">
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet">
<link href="https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css" rel="stylesheet">
<link rel="stylesheet" href="<?= e(asset('css/style.css') . '?v=' . filemtime(__DIR__ . '/../assets/css/style.css')) ?>">
<?php if (!empty($include_location_map)): ?>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="">
<?php endif; ?>
</head>
<body>

<nav class="navbar navbar-expand-lg navbar-lf sticky-top">
  <div class="container">
    <a class="navbar-brand d-flex align-items-center gap-2" href="<?= e(base_url()) ?>">
      <span class="brand-mark">🔧</span> LocalFix
    </a>
    <button class="navbar-toggler border-0" type="button" data-bs-toggle="collapse" data-bs-target="#lfNav"
            aria-controls="lfNav" aria-expanded="false" aria-label="Toggle navigation">
      <span class="navbar-toggler-icon"></span>
    </button>
    <div class="collapse navbar-collapse" id="lfNav">
      <ul class="navbar-nav me-auto mb-2 mb-lg-0">
        <?php foreach ($lf_nav as $item): ?>
          <?php if (!empty($item['children'])): ?>
            <?php
            $childActive = false;
            foreach ($item['children'] as $ch) {
                if ($lf_is_active($ch)) { $childActive = true; break; }
            }
            ?>
            <li class="nav-item dropdown">
              <a class="nav-link dropdown-toggle<?= $childActive ? ' active' : '' ?>" href="<?= e($item['url']) ?>"
                 data-bs-toggle="dropdown" aria-expanded="false" data-i18n="<?= e($item['label']) ?>"><?= e(lf_t($item['label'])) ?></a>
              <ul class="dropdown-menu shadow-sm">
                <?php foreach ($item['children'] as $ch): ?>
                  <li><a class="dropdown-item<?= $lf_is_active($ch) ? ' active' : '' ?>" href="<?= e($ch['url']) ?>" data-i18n="<?= e($ch['label']) ?>"><?= e(lf_t($ch['label'])) ?></a></li>
                <?php endforeach; ?>
              </ul>
            </li>
          <?php else: ?>
            <li class="nav-item">
              <a class="nav-link<?= $lf_is_active($item) ? ' active' : '' ?>"
                 href="<?= e($item['url']) ?>"
                 data-i18n="<?= e($item['label']) ?>"
                 <?= $lf_is_active($item) ? 'aria-current="page"' : '' ?>><?= e(lf_t($item['label'])) ?></a>
            </li>
          <?php endif; ?>
        <?php endforeach; ?>
      </ul>
      <ul class="navbar-nav align-items-lg-center gap-1">
        <li class="nav-item d-flex align-items-center me-lg-1">
          <div class="lf-lang-pill" role="group" aria-label="Language switch">
            <button type="button" class="lf-lang-btn<?= lf_lang() === 'bn' ? ' is-active' : '' ?>" data-lang-choice="bn">বাংলা</button>
            <span class="lf-lang-sep" aria-hidden="true">|</span>
            <button type="button" class="lf-lang-btn<?= lf_lang() === 'en' ? ' is-active' : '' ?>" data-lang-choice="en">EN</button>
          </div>
        </li>
        <li class="nav-item d-flex align-items-center me-lg-1">
          <button type="button" class="btn btn-sm lf-theme-btn" data-theme-toggle
                  aria-label="Toggle dark or light theme" title="Dark / Light theme">
            <span data-theme-icon aria-hidden="true"><?= lf_theme() === 'dark' ? '☀️' : '🌙' ?></span>
          </button>
        </li>
        <?php if ($lf_user): ?>
          <?php
          $lf_req_uri = (string)($_SERVER['REQUEST_URI'] ?? 'notifications.php');
          if (BASE_PATH !== '' && str_starts_with($lf_req_uri, BASE_PATH . '/')) {
              $lf_req_uri = substr($lf_req_uri, strlen(BASE_PATH));
          }
          $lf_return_to = ltrim($lf_req_uri, '/');
          if (!is_safe_internal_link($lf_return_to)) {
              $lf_return_to = 'notifications.php';
          }
          ?>
          <li class="nav-item dropdown"
              data-notif-dropdown
              data-feed-url="<?= e(base_url('notifications_feed.php')) ?>"
              data-action-url="<?= e(base_url('notifications.php')) ?>">
            <a class="nav-link" href="<?= e(base_url('notifications.php')) ?>"
               data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false"
               aria-label="Notifications<?= $lf_unread ? ", $lf_unread unread" : '' ?>">
              <span class="nav-icon-wrap" aria-hidden="true">🔔<?php if ($lf_unread): ?><span class="nav-badge" data-notif-badge><?= $lf_unread > 99 ? '99+' : $lf_unread ?></span><?php endif; ?></span>
              <span class="d-lg-none ms-1">Notifications<?= $lf_unread ? ' (' . $lf_unread . ')' : '' ?></span>
            </a>
            <div class="dropdown-menu dropdown-menu-end shadow lf-notif-menu">
              <div class="px-3 py-2 border-bottom d-flex justify-content-between align-items-center gap-2">
                <span class="fw-semibold small" data-notif-heading data-i18n="Notifications">
                  <?= e(lf_t('Notifications')) ?><?= $lf_unread ? ' (' . $lf_unread . ')' : '' ?>
                </span>
                <?php if ($lf_unread > 0): ?>
                  <form method="post" action="<?= e(base_url('notifications.php')) ?>" class="m-0">
                    <?= csrf_field() ?>
                    <input type="hidden" name="return_to" value="<?= e($lf_return_to) ?>">
                    <button class="btn btn-link btn-sm p-0 text-decoration-none" name="action" value="read_all" data-i18n="Mark all read"><?= e(lf_t('Mark all read')) ?></button>
                  </form>
                <?php endif; ?>
              </div>
              <div data-notif-list style="max-height:320px;overflow-y:auto">
                <div class="px-3 py-3 text-center small text-muted-2">Loading updates...</div>
              </div>
              <div class="px-3 py-2 border-top bg-light text-center">
                <a class="small fw-semibold text-decoration-none" href="<?= e(base_url('notifications.php')) ?>" data-i18n="View all notifications →">
                  <?= e(lf_t('View all notifications →')) ?>
                </a>
              </div>
            </div>
          </li>
          <li class="nav-item dropdown">
            <a class="nav-link dropdown-toggle d-flex align-items-center gap-2" href="#" data-bs-toggle="dropdown" aria-expanded="false">
              <?= avatar($lf_user['name'], 'sm') ?>
              <span class="d-none d-lg-inline"><?= e(explode(' ', $lf_user['name'])[0]) ?></span>
            </a>
            <ul class="dropdown-menu dropdown-menu-end shadow" style="min-width:230px">
              <li class="px-3 py-2 border-bottom">
                <div class="fw-semibold text-truncate"><?= e($lf_user['name']) ?></div>
                <div class="small text-muted-2 text-truncate"><?= e($lf_user['email']) ?></div>
                <div class="mt-1"><?= role_badge($lf_role) ?></div>
              </li>
              <li><a class="dropdown-item" href="<?= e(base_url('profile.php')) ?>" data-i18n="My profile"><?= e(lf_t('My profile')) ?></a></li>
              <?php if ($lf_role === 'customer'): ?>
                <li><a class="dropdown-item" href="<?= e(base_url('providers.php')) ?>" data-i18n="Browse pros"><?= e(lf_t('Browse pros')) ?></a></li>
                <li><a class="dropdown-item" href="<?= e(base_url('customer/payments.php')) ?>" data-i18n="Payments"><?= e(lf_t('Payments')) ?></a></li>
              <?php elseif ($lf_role === 'provider'): ?>
                <li><a class="dropdown-item" href="<?= e(base_url('provider/services.php')) ?>" data-i18n="Services & pricing"><?= e(lf_t('Services & pricing')) ?></a></li>
              <?php endif; ?>
              <li><a class="dropdown-item" href="<?= e(base_url('notifications.php')) ?>" data-i18n="Notifications"><?= e(lf_t('Notifications')) ?><?= $lf_unread ? ' (' . $lf_unread . ')' : '' ?></a></li>
              <li><a class="dropdown-item" href="<?= e(base_url($lf_role === 'admin' ? 'admin/complaints.php' : 'complaint.php')) ?>" data-i18n="Support & complaints"><?= e(lf_t('Support & complaints')) ?></a></li>
              <li><hr class="dropdown-divider"></li>
              <li>
                <form method="post" action="<?= e(base_url('logout.php')) ?>">
                  <?= csrf_field() ?>
                  <button type="submit" class="dropdown-item text-danger" data-i18n="Sign out"><?= e(lf_t('Sign out')) ?></button>
                </form>
              </li>
            </ul>
          </li>
        <?php else: ?>
          <li class="nav-item"><a class="nav-link" href="<?= e(base_url('login.php')) ?>" data-i18n="Sign in"><?= e(lf_t('Sign in')) ?></a></li>
          <li class="nav-item ms-lg-1 mt-2 mt-lg-0">
            <a class="btn btn-primary w-100" href="<?= e(base_url('register.php')) ?>" data-i18n="Create account"><?= e(lf_t('Create account')) ?></a>
          </li>
        <?php endif; ?>
      </ul>
    </div>
  </div>
</nav>

<?php if ($lf_flashes): ?>
  <div class="flash-stack" role="status" aria-live="polite">
    <?php foreach ($lf_flashes as $f): ?>
      <div class="alert alert-<?= e($f['type']) ?> alert-dismissible fade show mb-2" data-life="6000">
        <?= e($f['message']) ?>
        <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Dismiss"></button>
      </div>
    <?php endforeach; ?>
  </div>
<?php endif; ?>

<main class="<?= e($main_class ?? 'container py-4') ?>">
<?php if ($lf_breadcrumbs): ?>
  <nav aria-label="Breadcrumb" class="mb-3">
    <ol class="breadcrumb breadcrumb-lf">
      <?php foreach ($lf_breadcrumbs as $i => $crumb): ?>
        <?php $isLast = $i === count($lf_breadcrumbs) - 1; ?>
        <li class="breadcrumb-item<?= $isLast ? ' active' : '' ?>"<?= $isLast ? ' aria-current="page"' : '' ?>>
          <?php if ($isLast || empty($crumb['url'])): ?>
            <?= e($crumb['label']) ?>
          <?php else: ?>
            <a href="<?= e($crumb['url']) ?>"><?= e($crumb['label']) ?></a>
          <?php endif; ?>
        </li>
      <?php endforeach; ?>
    </ol>
  </nav>
<?php endif; ?>
