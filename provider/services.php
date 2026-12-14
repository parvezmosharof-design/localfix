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

$error = '';

if (is_post()) {
    csrf_check();
    $action  = post('action');
    $service = (int)post('service_id');
    $priceInput = post('price');

    if ($action === 'remove') {
        $own = $pdo->prepare("SELECT s.name FROM provider_services ps JOIN services s ON s.id = ps.service_id
                               WHERE ps.provider_id = ? AND ps.service_id = ?");
        $own->execute([$pid, $service]);
        $name = $own->fetchColumn();

        if ($name === false) {
            $error = 'That service is not on your list.';
        } else {
            // Blocked if it is already part of a live booking.
            $inUse = $pdo->prepare(
                "SELECT COUNT(*) FROM bookings
                  WHERE provider_id = ? AND service_id = ?
                    AND status IN ('pending','confirmed','in_progress')"
            );
            $inUse->execute([$pid, $service]);
            if ((int)$inUse->fetchColumn() > 0) {
                $error = 'You cannot remove “' . $name . '” while you have an active booking for it.';
            } else {
                $pdo->prepare("DELETE FROM provider_services WHERE provider_id = ? AND service_id = ?")
                    ->execute([$pid, $service]);
                redirect('provider/services.php', 'Removed “' . $name . '” from your services.');
            }
        }
    } else {
        if ($service <= 0) {
            $error = 'Choose a service.';
        } elseif (!preg_match('/\A(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?\z/', $priceInput)
            || (float)str_replace(',', '', $priceInput) > 1000000) {
            $error = 'Enter a price between 0 and 1,000,000.';
        } else {
            $price = (float)str_replace(',', '', $priceInput);
            $chk = $pdo->prepare("SELECT id, name FROM services WHERE id = ? AND status = 'active'");
            $chk->execute([$service]);
            $svc = $chk->fetch();
            if (!$svc) {
                $error = 'That service is no longer available.';
            } else {
                $exists = $pdo->prepare("SELECT 1 FROM provider_services WHERE provider_id = ? AND service_id = ?");
                $exists->execute([$pid, $service]);
                $isUpdate = (bool)$exists->fetchColumn();
                $upd = $pdo->prepare(
                    "INSERT INTO provider_services (provider_id, service_id, price) VALUES (?,?,?)
                     ON CONFLICT (provider_id, service_id) DO UPDATE SET price = EXCLUDED.price"
                )->execute([$pid, $service, $price]);

                redirect('provider/services.php',
                    $isUpdate ? 'Price updated for ' . $svc['name'] . '.' : 'Added ' . $svc['name'] . ' to your services.');
            }
        }
    }
}

$allServices = $pdo->query(
    "SELECT s.id, s.name, s.base_price, s.duration_minutes, c.name AS category_name, c.icon
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
      WHERE s.status = 'active'
      ORDER BY c.sort_order, s.name"
)->fetchAll();

$mineSt = $pdo->prepare(
    "SELECT ps.service_id, ps.price, s.name, s.base_price, s.duration_minutes,
            c.name AS category_name, c.icon,
            (SELECT COUNT(*) FROM bookings b
              WHERE b.provider_id = ps.provider_id AND b.service_id = ps.service_id
                AND b.status IN ('pending','confirmed','in_progress')) AS active_bookings,
            (SELECT COUNT(*) FROM bookings b
              WHERE b.provider_id = ps.provider_id AND b.service_id = ps.service_id
                AND b.status = 'completed') AS completed_jobs
       FROM provider_services ps
       JOIN services s           ON s.id = ps.service_id
       JOIN service_categories c ON c.id = s.category_id
      WHERE ps.provider_id = ?
      ORDER BY c.sort_order, s.name"
);
$mineSt->execute([$pid]);
$mine = $mineSt->fetchAll();

$mineIds = array_column($mine, 'service_id');
$available = array_values(array_filter($allServices, static fn($s) => !in_array((int)$s['id'], $mineIds, true)));
$totalEarnings = 0.0;
foreach ($mine as $m) {
    $totalEarnings += (float)$m['price'] * (int)$m['completed_jobs'];
}

$page_title = 'My Services & Pricing';
$breadcrumbs = [['label' => 'Dashboard', 'url' => base_url('provider/index.php')], ['label' => 'Services']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">My services and pricing</h1>
    <p class="text-muted-2 mb-0">
      <?= count($mine) ?> service<?= count($mine) === 1 ? '' : 's' ?> offered
      <?php if ($mine): ?>· list price <?= e(money($totalEarnings)) ?> across completed jobs<?php endif; ?>
    </p>
  </div>
  <a class="btn btn-outline-secondary" href="<?= e(base_url('provider/index.php')) ?>">← Dashboard</a>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<?php if (!$mine): ?>
  <div class="card mb-4">
    <div class="empty-state">
      <div class="empty-icon">🛠️</div>
      <h5>You have not listed any services yet</h5>
      <p>Add the services you offer with your own price. Customers only see you for the services you list here.</p>
    </div>
  </div>
<?php else: ?>
  <div class="card mb-4">
    <div class="card-header bg-white p-3">
      <h2 class="h6 fw-semibold mb-0" data-i18n="Services you offer"><?= e(lf_t('Services you offer')) ?></h2>
    </div>

    <!-- Mobile Stacked Cards (< 768px) -->
    <div class="d-md-none p-3 d-grid gap-3">
      <?php foreach ($mine as $m):
        $catTheme = lf_category_theme((string)($m['category_name'] ?? ''), (string)($m['icon'] ?? '🔧'));
      ?>
        <div class="lf-job-card">
          <div class="d-flex justify-content-between align-items-start gap-2">
            <div class="d-flex align-items-start gap-2 min-w-0">
              <span class="lf-cat-badge" style="background:<?= e($catTheme['bg']) ?>;color:<?= e($catTheme['fg']) ?>;border-color:<?= e($catTheme['border']) ?>">
                <?= e($m['icon'] ?: '🔧') ?>
              </span>
              <div class="min-w-0">
                <div class="fw-bold"><?= e($m['name']) ?></div>
                <div class="small text-muted-2"><?= e($m['category_name']) ?> · <?= (int)$m['duration_minutes'] ?> min</div>
              </div>
            </div>
            <span class="lf-price-pill flex-shrink-0"><?= e(money($m['price'])) ?></span>
          </div>

          <div class="d-flex justify-content-between align-items-center gap-2 mt-3">
            <?php if ((int)$m['active_bookings'] > 0): ?>
              <span class="badge status-badge bg-warning"><?= (int)$m['active_bookings'] ?> active</span>
            <?php else: ?>
              <span class="small text-muted-2"><?= (int)$m['completed_jobs'] ?> done</span>
            <?php endif; ?>
            <form method="post" class="d-inline"
                  data-confirm="Remove <?= e($m['name']) ?> from your services? Customers will stop seeing it.">
              <?= csrf_field() ?>
              <input type="hidden" name="action" value="remove">
              <input type="hidden" name="service_id" value="<?= (int)$m['service_id'] ?>">
              <button class="btn btn-sm btn-outline-danger" name="action" value="remove" data-i18n="Remove"><?= e(lf_t('Remove')) ?></button>
            </form>
          </div>

          <details class="lf-more-details mt-2">
            <summary><span data-i18n="More details"><?= e(lf_t('More details')) ?></span> ▾</summary>
            <div class="small text-muted-2 pt-2 border-top mt-1 d-flex justify-content-between">
              <span>Platform base price</span>
              <span><?= e(money($m['base_price'])) ?></span>
            </div>
          </details>
        </div>
      <?php endforeach; ?>
    </div>

    <!-- Desktop Table (>= 768px) -->
    <div class="table-responsive d-none d-md-block">
      <table class="table">
        <thead>
          <tr><th>Service</th><th>Category</th><th>Your price</th><th>Platform price</th><th>Jobs</th><th></th></tr>
        </thead>
        <tbody>
          <?php foreach ($mine as $m): ?>
            <tr>
              <td>
                <span class="fw-semibold"><?= e($m['icon']) ?> <?= e($m['name']) ?></span>
                <div class="small text-muted-2">about <?= (int)$m['duration_minutes'] ?> min</div>
              </td>
              <td class="small"><?= e($m['category_name']) ?></td>
              <td class="fw-semibold"><?= e(money($m['price'])) ?></td>
              <td class="small text-muted-2"><?= e(money($m['base_price'])) ?></td>
              <td>
                <span class="small"><?= (int)$m['completed_jobs'] ?> done</span>
                <?php if ((int)$m['active_bookings'] > 0): ?>
                  <div><span class="badge status-badge bg-warning"><?= (int)$m['active_bookings'] ?> active</span></div>
                <?php endif; ?>
              </td>
              <td class="text-end">
                <form method="post" class="d-inline"
                      data-confirm="Remove <?= e($m['name']) ?> from your services? Customers will stop seeing it.">
                  <?= csrf_field() ?>
                  <input type="hidden" name="action" value="remove">
                  <input type="hidden" name="service_id" value="<?= (int)$m['service_id'] ?>">
                  <button class="btn btn-sm btn-outline-danger" name="action" value="remove">Remove</button>
                </form>
              </td>
            </tr>
          <?php endforeach; ?>
        </tbody>
      </table>
    </div>
  </div>
<?php endif; ?>

<div class="row g-4">
  <div class="col-lg-5">
    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-3"><?= $mine ? 'Add another service' : 'Add your first service' ?></h2>

      <?php if ($available): ?>
        <form method="post" data-once>
          <?= csrf_field() ?>
          <div class="mb-3">
            <label class="form-label" for="service_id">Service</label>
            <select id="service_id" name="service_id" class="form-select" required>
              <option value="">Choose a service…</option>
              <?php
              // Group the remaining catalogue by category so the <select> is readable.
              $grouped = [];
              foreach ($available as $s) {
                  $grouped[$s['category_name']][] = $s;
              }
              foreach ($grouped as $catName => $items): ?>
                <optgroup label="<?= e(reset($items)['icon'] . ' ' . $catName) ?>">
                  <?php foreach ($items as $s): ?>
                    <option value="<?= (int)$s['id'] ?>"<?= (int)old('service_id') === (int)$s['id'] ? ' selected' : '' ?>>
                      <?= e($s['name']) ?> — platform price <?= e(money($s['base_price'])) ?>
                    </option>
                  <?php endforeach; ?>
                </optgroup>
              <?php endforeach; ?>
            </select>
            <div class="form-hint">The platform price is a guide. Set your own rate based on your experience and area.</div>
          </div>
          <div class="mb-3">
            <label class="form-label" for="price">Your price</label>
            <div class="input-group">
              <span class="input-group-text">৳</span>
              <input id="price" name="price" type="number" min="0" max="1000000" step="1" required
                     class="form-control" value="<?= e(old('price')) ?>" placeholder="0">
            </div>
            <div class="form-hint">Customers see this exact figure when they book.</div>
          </div>
          <button class="btn btn-primary w-100" type="submit" data-busy-text="Saving...">Save service</button>
        </form>
      <?php else: ?>
        <p class="text-muted-2 small mb-0">
          You already offer every service in the catalogue. An admin can add more services from the Services area.
        </p>
      <?php endif; ?>
    </div>
  </div>

  <div class="col-lg-7">
    <div class="card p-4">
      <?php if ($mine): ?>
        <h2 class="h6 fw-semibold mb-3">Quick price update</h2>
        <form method="post" data-once class="mb-3">
          <?= csrf_field() ?>
          <div class="row g-2 align-items-end">
            <div class="col-7">
              <label class="form-label" for="edit_service">Service</label>
              <select id="edit_service" name="service_id" class="form-select" required>
                <?php foreach ($mine as $m): ?>
                  <option value="<?= (int)$m['service_id'] ?>"><?= e($m['name']) ?></option>
                <?php endforeach; ?>
              </select>
            </div>
            <div class="col-3">
              <label class="form-label" for="edit_price">New price</label>
              <div class="input-group">
                <span class="input-group-text">৳</span>
                <input id="edit_price" name="price" type="number" min="0" step="1" required class="form-control" placeholder="0">
              </div>
            </div>
            <div class="col-2 d-grid">
              <button class="btn btn-outline-primary" type="submit" data-busy-text="Saving...">Update</button>
            </div>
          </div>
        </form>
      <?php endif; ?>

      <details class="border rounded-3 p-3">
        <summary class="small fw-semibold">Pricing tips &amp; policies</summary>
        <div class="d-grid gap-2 small text-muted-2 mt-2">
          <div><b>Competitive pricing:</b> Compare your rate with platform defaults.</div>
          <div><b>All-inclusive rate:</b> Include visit or travel fees in your base price.</div>
          <div><b>Existing bookings:</b> Price updates apply to future requests only.</div>
        </div>
      </details>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
