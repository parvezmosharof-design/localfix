<?php
require __DIR__ . '/../config/database.php';
require_role('admin');

$error = '';

if (is_post()) {
    csrf_check();
    $action = post('action');
    // The hide/show button carries the target state instead of an action name.
    if ($action === '' && post('status') !== '') {
        $action = 'status';
    }
    $id     = (int)post('id');

    // "create" has no existing row to load, so only look one up when needed.
    $s = null;
    if ($action !== 'create') {
        $st = $pdo->prepare("SELECT id, name FROM services WHERE id = ?");
        $st->execute([$id]);
        $s = $st->fetch();

        if (!$s) {
            flash('danger', 'That service could not be found.');
            redirect('admin/services.php');
        }
    }

    if ($action === 'status') {
        $status = post('status') === 'active' ? 'active' : 'inactive';
        $pdo->prepare("UPDATE services SET status = ? WHERE id = ?")->execute([$status, $id]);
        flash('success', $s['name'] . ' is now ' . $status . '.');
        redirect('admin/services.php');
    }

    if ($action === 'update' || $action === 'create') {
        $name     = trim(post('name'));
        $category = (int)post('category_id');
        $priceRaw = post('base_price');
        $durRaw   = post('duration_minutes');
        $desc     = trim(post('description'));

        $bad = $pdo->prepare("SELECT id FROM service_categories WHERE id = ?");
        $bad->execute([$category]);
        $hasCategory = (bool)$bad->fetchColumn();

        if ($name === '' || mb_strlen($name) > 120) {
            $error = 'Enter a service name of 120 characters or fewer.';
        } elseif (!$hasCategory) {
            $error = 'Choose a valid category.';
        } elseif (!preg_match('/\A(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?\z/', $priceRaw)
            || (float)str_replace(',', '', $priceRaw) > 1000000) {
            $error = 'Enter a base price between 0 and 1,000,000.';
        } elseif (!ctype_digit($durRaw) || (int)$durRaw < 15 || (int)$durRaw > 1440) {
            $error = 'Enter a duration between 15 and 1440 minutes.';
        } elseif (mb_strlen($desc) > 200) {
            $error = 'Description must be 200 characters or fewer.';
        } else {
            $price    = (float)str_replace(',', '', $priceRaw);
            $duration = (int)$durRaw;
            if ($action === 'create') {
                $pdo->prepare(
                    "INSERT INTO services (category_id, name, description, base_price, duration_minutes, status)
                     VALUES (?,?,?,?,?,'active')"
                )->execute([$category, $name, $desc, $price, $duration]);
                flash('success', '“' . $name . '” was added to the catalogue.');
                redirect('admin/services.php');
            }
            $pdo->prepare(
                "UPDATE services SET category_id = ?, name = ?, description = ?, base_price = ?, duration_minutes = ?
                  WHERE id = ?"
            )->execute([$category, $name, $desc, $price, $duration, $id]);
            flash('success', '“' . $name . '” was updated.');
            redirect('admin/services.php');
        }
    }

    if ($action === 'delete') {
        $used = $pdo->prepare("SELECT COUNT(*) FROM bookings WHERE service_id = ?");
        $used->execute([$id]);
        $usedCount = (int)$used->fetchColumn();
        $listed = $pdo->prepare("SELECT COUNT(*) FROM provider_services WHERE service_id = ?");
        $listed->execute([$id]);
        $listedCount = (int)$listed->fetchColumn();

        if ($usedCount > 0) {
            $error = '“' . $s['name'] . '” is used by ' . $usedCount . ' booking(s), so it cannot be deleted. '
                   . 'Mark it inactive instead to hide it from customers.';
        } else {
            $pdo->prepare("DELETE FROM services WHERE id = ?")->execute([$id]);
            flash('success', '“' . $s['name'] . '” was deleted'
                . ($listedCount > 0 ? ' and removed from ' . $listedCount . ' provider listing(s).' : '.'));
            redirect('admin/services.php');
        }
    }
}

$categories = $pdo->query("SELECT id, name, icon FROM service_categories ORDER BY sort_order, name")->fetchAll();

$st = $pdo->query(
    "SELECT s.*, c.name AS category_name, c.icon,
            (SELECT COUNT(*) FROM provider_services ps WHERE ps.service_id = s.id) AS provider_count,
            (SELECT COUNT(*) FROM bookings b WHERE b.service_id = s.id) AS booking_count,
            (SELECT COALESCE(ROUND(AVG(ps.price),0),0) FROM provider_services ps WHERE ps.service_id = s.id) AS avg_price
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
      ORDER BY c.sort_order, s.name"
);
$services = $st->fetchAll();

$grouped = [];
foreach ($services as $s) {
    $grouped[$s['category_name'] . '|' . $s['icon']][] = $s;
}

$page_title = 'Services';
$breadcrumbs = [['label' => 'Admin', 'url' => base_url('admin/index.php')], ['label' => 'Services']];
include __DIR__ . '/../includes/header.php';
?>

<div class="d-flex justify-content-between align-items-end flex-wrap gap-2 mb-3">
  <div>
    <h1 class="h3 page-title mb-1">Service catalogue</h1>
    <p class="text-muted-2 mb-0">
      <?= count($services) ?> service<?= count($services) === 1 ? '' : 's' ?> across <?= count($categories) ?> categories
    </p>
  </div>
  <div class="d-flex gap-2">
    <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/categories.php')) ?>">Manage categories</a>
    <a class="btn btn-outline-secondary" href="<?= e(base_url('admin/index.php')) ?>">← Dashboard</a>
  </div>
</div>

<?php if ($error): ?>
  <div class="alert alert-danger"><?= e($error) ?></div>
<?php endif; ?>

<div class="row g-4">
  <div class="col-lg-8">
    <div class="card">
      <div class="table-responsive">
        <table class="table">
          <thead>
            <tr><th>Service</th><th>Category</th><th>Base price</th><th>Avg. offered</th><th>Bookings</th><th>Status</th><th class="text-end">Actions</th></tr>
          </thead>
          <tbody>
            <?php foreach ($services as $s): ?>
              <?php
              $fid = 'service-' . (int)$s['id'];
              $inUse = (int)$s['booking_count'] > 0;
              ?>
              <tr>
                <td>
                  <form method="post" id="<?= e($fid) ?>">
                    <?= csrf_field() ?>
                    <input class="form-control form-control-sm fw-semibold mb-1" name="name"
                           value="<?= e($s['name']) ?>" maxlength="120" required aria-label="Service name">
                    <input class="form-control form-control-sm" name="description"
                           value="<?= e($s['description']) ?>" maxlength="200" placeholder="Short description"
                           aria-label="Description">
                    <input class="form-control form-control-sm mt-1" name="duration_minutes" type="number"
                           min="15" max="1440" step="5" value="<?= (int)$s['duration_minutes'] ?>"
                           aria-label="Duration in minutes" title="Duration in minutes">
                  </form>
                </td>
                <td>
                  <select class="form-select form-select-sm" name="category_id" form="<?= e($fid) ?>" aria-label="Category">
                    <?php foreach ($categories as $c): ?>
                      <option value="<?= (int)$c['id'] ?>"<?= (int)$c['id'] === (int)$s['category_id'] ? ' selected' : '' ?>>
                        <?= e($c['icon'] . ' ' . $c['name']) ?>
                      </option>
                    <?php endforeach; ?>
                  </select>
                </td>
                <td>
                  <div class="input-group input-group-sm" style="max-width:130px">
                    <span class="input-group-text">&#2547;</span>
                    <input class="form-control" name="base_price" form="<?= e($fid) ?>" type="number"
                           min="0" max="1000000" step="1" value="<?= e((string)(float)$s['base_price']) ?>"
                           aria-label="Base price">
                  </div>
                </td>
                <td class="small text-muted-2">
                  <?= e(money($s['avg_price'])) ?>
                  <div><?= (int)$s['provider_count'] ?> pro(s)</div>
                </td>
                <td class="small"><?= (int)$s['booking_count'] ?></td>
                <td>
                  <span class="badge status-badge bg-<?= $s['status'] === 'active' ? 'success' : 'secondary' ?>">
                    <?= e(label($s['status'])) ?>
                  </span>
                </td>
                <td class="text-end">
                  <div class="d-flex gap-1 justify-content-end flex-wrap">
                    <input type="hidden" name="id" form="<?= e($fid) ?>" value="<?= (int)$s['id'] ?>">
                    <button class="btn btn-sm btn-outline-primary" form="<?= e($fid) ?>" name="action" value="update">Save</button>
                      <button class="btn btn-sm btn-outline-secondary" form="<?= e($fid) ?>" name="status"
                              value="<?= $s['status'] === 'active' ? 'inactive' : 'active' ?>"
                              title="<?= $s['status'] === 'active' ? 'Hide from customers' : 'Make bookable' ?>">
                        <?= $s['status'] === 'active' ? 'Hide' : 'Show' ?>
                      </button>
                    <button class="btn btn-sm btn-outline-danger" form="<?= e($fid) ?>" name="action" value="delete"
                            <?= $inUse ? 'disabled title="Used by bookings, so hide it instead"' : 'data-confirm="Delete ' . e($s['name']) . '? This cannot be undone."' ?>>Delete</button>
                  </div>
                </td>
              </tr>
            <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
  </div>

  <div class="col-lg-4">
    <div class="card p-4 mb-4">
      <h2 class="h6 fw-semibold mb-3">Add a service</h2>
      <form method="post" data-once>
        <?= csrf_field() ?>
        <div class="mb-2">
          <label class="form-label" for="name">Name</label>
          <input id="name" name="name" class="form-control" maxlength="120" required value="<?= e(old('name')) ?>" placeholder="e.g. Geyser Installation">
        </div>
        <div class="mb-2">
          <label class="form-label" for="description">Description</label>
          <textarea id="description" name="description" class="form-control" rows="2" data-counter="#descCount"
                    maxlength="200"><?= e(old('description')) ?></textarea>
          <div class="form-hint"><span id="descCount">0 / 200</span> characters</div>
        </div>
        <div class="mb-2">
          <label class="form-label" for="category_id">Category</label>
          <select id="category_id" name="category_id" class="form-select" required>
            <option value="">Choose a category…</option>
            <?php foreach ($categories as $c): ?>
              <option value="<?= (int)$c['id'] ?>"><?= e($c['icon'] . ' ' . $c['name']) ?></option>
            <?php endforeach; ?>
          </select>
        </div>
        <div class="row g-2 mb-3">
          <div class="col-6">
            <label class="form-label" for="base_price">Base price</label>
            <div class="input-group">
              <span class="input-group-text">৳</span>
              <input id="base_price" name="base_price" type="number" min="0" step="1" required class="form-control" placeholder="0">
            </div>
          </div>
          <div class="col-6">
            <label class="form-label" for="duration_minutes">Minutes</label>
            <input id="duration_minutes" name="duration_minutes" type="number" min="15" max="1440" step="5"
                   required class="form-control" value="60">
          </div>
        </div>
        <button class="btn btn-primary w-100" name="action" value="create" type="submit" data-busy-text="Adding...">
          Add service
        </button>
      </form>
    </div>

    <div class="card p-4">
      <h2 class="h6 fw-semibold mb-2">How pricing works</h2>
      <ul class="small text-muted-2 ps-3 mb-0">
        <li>The base price here is only a guide shown to customers.</li>
        <li>Providers set their own price per service and that is what they earn.</li>
        <li>“Hide” removes a service from search and booking without breaking past bookings.</li>
        <li>A service used by any booking cannot be deleted, only hidden.</li>
      </ul>
    </div>
  </div>
</div>

<?php include __DIR__ . '/../includes/footer.php'; ?>
